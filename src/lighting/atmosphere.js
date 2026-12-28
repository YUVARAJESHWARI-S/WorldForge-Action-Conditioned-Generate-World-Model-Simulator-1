import { Color, Vector3 } from 'three'
import { clamp, lerp, smoothstep, damp } from '../core/noise.js'
import { runtime } from '../core/runtime.js'
import { shared } from '../shaders/global.js'

/** Weather targets; runtime.wx eases towards the active one. */
export const WEATHER = {
  clear: { label: 'Clear', cloud: 0.22, fog: 1, rain: 0, wet: 0, wind: 0.25, dust: 0, storm: 0 },
  cloudy: { label: 'Overcast', cloud: 0.86, fog: 1.6, rain: 0, wet: 0.08, wind: 0.45, dust: 0, storm: 0 },
  rain: { label: 'Rain', cloud: 0.95, fog: 3, rain: 0.65, wet: 0.85, wind: 0.5, dust: 0, storm: 0 },
  storm: { label: 'Storm', cloud: 1, fog: 4.2, rain: 1, wet: 1, wind: 1, dust: 0, storm: 1 },
  fog: { label: 'Fog', cloud: 0.7, fog: 13, rain: 0, wet: 0.35, wind: 0.08, dust: 0, storm: 0 },
  dust: { label: 'Dust', cloud: 0.35, fog: 9, rain: 0, wet: 0, wind: 0.95, dust: 1, storm: 0 },
}

// Keyframes by sine of the sun's elevation: zenith, horizon, sunlight, sunlight strength
const KEYS = [
  [-0.35, [0.0035, 0.006, 0.015], [0.009, 0.013, 0.025], [0.35, 0.45, 0.7], 0],
  [-0.12, [0.012, 0.022, 0.06], [0.07, 0.055, 0.075], [0.9, 0.3, 0.12], 0],
  [-0.01, [0.05, 0.085, 0.19], [0.52, 0.26, 0.15], [1, 0.32, 0.1], 0.35],
  [0.08, [0.085, 0.16, 0.34], [0.66, 0.42, 0.27], [1, 0.52, 0.24], 2.5],
  [0.25, [0.10, 0.21, 0.46], [0.56, 0.55, 0.53], [1, 0.76, 0.52], 4.3],
  [0.6, [0.10, 0.23, 0.53], [0.48, 0.58, 0.70], [1, 0.92, 0.80], 5.4],
  [1.01, [0.09, 0.22, 0.54], [0.46, 0.58, 0.72], [1, 0.95, 0.87], 5.8],
]
const at = (e, k) => {
  let i = 0
  while (i < KEYS.length - 2 && e > KEYS[i + 1][0]) i++
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]))
  return Array.isArray(a[k]) ? a[k].map((v, j) => lerp(v, b[k][j], t)) : lerp(a[k], b[k], t)
}

/** Output of the sky model for the current moment; read by the sky dome, lights, fog and smoke. */
export const sky = {
  zenith: new Color(), horizon: new Color(), sun: new Color(), sunPower: 0, moonPower: 0, fog: new Color(), fogDensity: 0.0006,
  weights: [1, 0, 0], iblTint: new Color(), glow: new Color(), ibl: 1, exposure: 1, elevation: 1,
}

const moon = new Vector3(-0.35, 0.62, 0.45).normalize()
const grey = new Color()

export function updateAtmosphere(hour, weather, def, dt) {
  const wx = runtime.wx, target = WEATHER[weather]
  for (const k of Object.keys(wx)) wx[k] = k === 'wet' ? damp(wx[k], target[k], target[k] > wx[k] ? 0.6 : 0.15, dt) : damp(wx[k], target[k], 0.9, dt)

  const a = (hour - 6) / 12 * Math.PI                          // sunrise 6:00, sunset 18:00
  runtime.sunDir.set(Math.cos(a) * 0.92, Math.sin(a) * 0.86, 0.42 * Math.sin(a) + 0.16).normalize()
  const e = runtime.sunDir.y
  sky.elevation = e
  sky.zenith.setRGB(...at(e, 1)); sky.horizon.setRGB(...at(e, 2)); sky.sun.setRGB(...at(e, 3))

  const over = smoothstep(0.35, 1, wx.cloud)
  const lum = sky.horizon.r * 0.3 + sky.horizon.g * 0.55 + sky.horizon.b * 0.15
  grey.setRGB(lum * 0.86, lum * 0.92, lum).multiplyScalar(lerp(0.78, 0.42, wx.storm))
  sky.horizon.lerp(grey, over * 0.92); sky.zenith.lerp(grey.clone().multiplyScalar(0.72), over * 0.94)
  if (wx.dust > 0.01) {
    const d = new Color(...def.dust).multiplyScalar(lum * 1.75)
    sky.horizon.lerp(d, wx.dust * 0.85); sky.zenith.lerp(d.multiplyScalar(0.8), wx.dust * 0.6)
  }
  sky.sunPower = at(e, 4) * (1 - over * 0.93) * (1 - wx.dust * 0.55)
  runtime.night = 1 - smoothstep(-0.08, 0.1, e)
  sky.moonPower = 0.22 * runtime.night * (1 - over * 0.8)
  runtime.lightDir.copy(sky.sunPower > 0.02 || e > 0 ? runtime.sunDir : moon)
  if (runtime.lightDir.y < 0.045 && e <= 0.045 && e > -0.05) { runtime.lightDir.y = 0.045; runtime.lightDir.normalize() }
  runtime.sunColor.copy(sky.sunPower > 0.02 ? sky.sun : grey.setRGB(0.5, 0.65, 1))

  // image-based light: weights for the day / sunset / night HDRIs
  const nightW = 1 - smoothstep(-0.16, 0.0, e), dayW = smoothstep(0.03, 0.24, e)
  sky.weights = [dayW, Math.max(0, 1 - dayW - nightW), nightW]
  sky.ibl = (def.ibl ?? 1.15) * lerp(0.05, 1, smoothstep(-0.16, 0.22, e)) * lerp(1, 0.82, over) * lerp(1, 0.6, wx.storm) + runtime.flash * 0.7
  sky.iblTint.setRGB(1, 1, 1).lerp(grey.setRGB(0.92, 0.97, 1.05), over)

  // city lights brighten the night air
  sky.horizon.add(grey.setRGB(...(def.nightGlow ?? [0, 0, 0])).multiplyScalar(runtime.night * 1.6))

  // fog takes the horizon colour, warmed towards the sun in the shader
  sky.fog.copy(sky.horizon).lerp(sky.zenith, 0.22)
  if (runtime.flash > 0) sky.fog.addScalar(runtime.flash * 0.35)
  sky.fogDensity = def.fog.density * wx.fog
  shared.uFogSun.value.copy(sky.sun).multiplyScalar(clamp(sky.sunPower * 0.16, 0, 0.8) * lerp(1, 0.4, wx.dust))
  shared.uFogShape.value.set(def.fog.base, lerp(def.fog.falloff, 0.012, smoothstep(2, 9, wx.fog)), def.fog.uniform ?? 0.3, 0)
  shared.uSunDir.value.copy(runtime.sunDir)
  shared.uNight.value = runtime.night
  shared.uWet.value = wx.wet * (def.wetness ?? 1)
  shared.uWind.value.set(def.wind[0], def.wind[1], wx.wind)
  shared.uDustColor.value.setRGB(...def.dust)
  sky.glow.setRGB(...(def.nightGlow ?? [0.004, 0.006, 0.011])).multiplyScalar(runtime.night)
  sky.exposure = (def.exposure ?? 1.05) * lerp(0.92, 1.9, runtime.night) * lerp(1, 1.18, over * (1 - runtime.night))
}
