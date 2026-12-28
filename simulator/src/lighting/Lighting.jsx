import { useMemo, useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PMREMGenerator, Scene, Mesh, SphereGeometry, ShaderMaterial, BackSide, Vector3, Matrix4, FogExp2, Color } from 'three'
import { sky, updateAtmosphere } from './atmosphere.js'
import { runtime } from '../core/runtime.js'
import { shared } from '../shaders/global.js'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'
import { damp } from '../core/noise.js'

/**
 * Image-based lighting. Three HDR photographs (day, sunset, night) are cross-faded by sun height,
 * turned so that their bright side faces our sun, tinted by the weather and re-filtered with
 * PMREM whenever the light has changed enough to notice.
 */
function useHDRI(world) {
  const { gl, scene } = useThree()
  const rig = useMemo(() => {
    const pm = new PMREMGenerator(gl)
    const mat = new ShaderMaterial({
      side: BackSide, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { a: { value: null }, b: { value: null }, c: { value: null }, w: { value: new Vector3() }, tint: { value: new Color() }, rot: { value: 0 }, over: { value: 0 }, glow: { value: new Color() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D a,b,c; uniform vec3 w,tint,glow; uniform float rot,over;
        void main(){ vec3 d = normalize( vD ); vec2 uv = vec2( atan( d.z, d.x ) / 6.28318 + .5 + rot, asin( clamp( d.y, -1., 1. ) ) / 3.14159 + .5 );
        vec3 col = textureLod( a, uv, 0. ).rgb * w.x + textureLod( b, uv, 0. ).rgb * w.y + textureLod( c, uv, 0. ).rgb * w.z;
        float g = dot( col, vec3( .3, .55, .15 ) ); vec3 grey = mix( vec3( g ), vec3( .34 ) * ( .6 + .5 * clamp( d.y, 0., 1. ) ), .7 ) * ( d.y < 0. ? .55 : 1. );
        col = mix( mix( vec3( dot( col, vec3( .3, .55, .15 ) ) ), col, .72 ), grey, over ); gl_FragColor = vec4( col * tint + glow, 1. ); }`,
    })
    const s = new Scene(); s.add(new Mesh(new SphereGeometry(5, 32, 24), mat))
    return { pm, mat, scene: s, rt: null, key: null }
  }, [gl])
  useEffect(() => () => { rig.rt?.dispose(); rig.pm.dispose(); rig.mat.dispose(); scene.environment = null }, [rig, scene])
  useEffect(() => { const u = rig.mat.uniforms; [u.a.value, u.b.value, u.c.value] = world.hdris; rig.key = null }, [rig, world])
  return () => {
    const az = Math.atan2(runtime.sunDir.z, runtime.sunDir.x) / (2 * Math.PI)
    const key = [...sky.weights, runtime.wx.cloud, az * 2]
    if (!rig.key || key.some((v, i) => Math.abs(v - rig.key[i]) > 0.05)) {
      rig.key = key
      const u = rig.mat.uniforms
      u.w.value.set(...sky.weights); u.tint.value.copy(sky.iblTint); u.glow.value.copy(sky.glow).multiplyScalar(1 / Math.max(sky.ibl, 0.03)); u.rot.value = 0.6 - (az + 0.5); u.over.value = Math.max(0, runtime.wx.cloud - 0.35) / 0.65 * 0.9
      const next = rig.pm.fromScene(rig.scene, 0, 0.1, 20)
      scene.environment = next.texture
      rig.rt?.dispose(); rig.rt = next
    }
    scene.environmentIntensity = sky.ibl
  }
}

export function Lighting({ world }) {
  const { scene, gl } = useThree()
  const q = QUALITY[useStore(s => s.settings.quality)]
  const sun = useRef(), pool = useRef([])
  const refreshIBL = useHDRI(world)
  const tmp = useMemo(() => ({ m: new Matrix4(), v: new Vector3(), c: new Vector3(), next: 6, t: 0 }), [])
  useMemo(() => { scene.fog = new FogExp2(0x000000, 0.0005) }, [scene])

  useEffect(() => {
    const l = sun.current, r = q.shadowRange
    l.shadow.mapSize.set(q.shadow, q.shadow); l.shadow.map?.dispose(); l.shadow.map = null
    Object.assign(l.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 620 }); l.shadow.camera.updateProjectionMatrix()
  }, [q])

  useFrame(({ camera }, dt) => {
    const st = useStore.getState(), d = Math.min(dt, 0.1)
    if (st.settings.dayLength > 0 && st.phase === 'playing') useStore.setState({ time: (st.time + d * 24 / (st.settings.dayLength * 60)) % 24 })
    // lightning
    if (runtime.wx.storm > 0.5 && (tmp.next -= d) < 0) { tmp.next = 3 + Math.random() * 9; runtime.flash = 1 }
    runtime.flash = runtime.flash > 0.01 ? damp(runtime.flash, 0, Math.random() < 0.15 ? 1 : 7, d) : 0

    updateAtmosphere(st.time, st.weather, world.def, runtime.snap ? 100 : d)
    if (!runtime.freeze) shared.uTime.value += d
    scene.fog.color.copy(sky.fog); scene.fog.density = sky.fogDensity
    gl.toneMappingExposure = sky.exposure
    refreshIBL()

    // one shadow frustum follows the viewer, snapped to texels so edges do not crawl
    const l = sun.current, texel = 2 * q.shadowRange / q.shadow
    camera.getWorldDirection(tmp.v).setY(0).normalize()
    tmp.c.copy(camera.position).addScaledVector(tmp.v, q.shadowRange * 0.55)
    tmp.m.lookAt(runtime.lightDir, new Vector3(), new Vector3(0, 1, 0))
    const inv = tmp.m.clone().invert()
    tmp.c.applyMatrix4(inv); tmp.c.x = Math.round(tmp.c.x / texel) * texel; tmp.c.y = Math.round(tmp.c.y / texel) * texel; tmp.c.applyMatrix4(tmp.m)
    l.target.position.copy(tmp.c); l.position.copy(tmp.c).addScaledVector(runtime.lightDir, 300)
    l.target.updateMatrixWorld()
    l.color.copy(runtime.sunColor)
    l.intensity = sky.sunPower > 0.02 ? sky.sunPower : sky.moonPower
    l.shadow.normalBias = 0.05 + texel * 0.6; l.shadow.bias = -0.0004

    // a small pool of real lights is handed to whichever lamps are nearest
    const on = runtime.night * (world.def.lampsNeedPower && !st.power ? 0 : 1)
    if ((tmp.t -= d) < 0) {
      tmp.t = 0.35
      tmp.v.multiplyScalar(14).add(camera.position)
      const near = world.lamps.map(p => [p, (p.pos[0] - tmp.v.x) ** 2 + (p.pos[2] - tmp.v.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, q.lamps).map(x => x[0])
      const free = near.filter(p => !pool.current.some(l => l?.userData.lamp === p))
      pool.current.forEach(l => { if (l && !near.includes(l.userData.lamp)) l.userData.next = free.shift() ?? null })
    }
    for (const p of pool.current) {
      if (!p) continue
      const u = p.userData
      if (u.next !== undefined && (p.intensity < 0.5 || runtime.snap)) { u.lamp = u.next; u.next = undefined; if (u.lamp) { p.position.set(...u.lamp.pos); p.color.set(u.lamp.color ?? 0xffc98a); p.distance = u.lamp.range ?? 34 } }
      p.intensity = damp(p.intensity, u.next === undefined && u.lamp ? (u.lamp.always ? Math.max(on, st.power ? 0.35 : 0) : on) * (u.lamp.power ?? 160) : 0, 9, runtime.snap ? 9 : d)
    }
  }, -5)

  return <>
    <directionalLight ref={sun} castShadow />
    {Array.from({ length: q.lamps }, (_, i) => <pointLight key={i} ref={r => { pool.current[i] = r }} intensity={0} decay={2} distance={34} />)}
  </>
}
