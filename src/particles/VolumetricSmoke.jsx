import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { Data3DTexture, RedFormat, UnsignedByteType, LinearFilter, RepeatWrapping, ShaderMaterial, BoxGeometry, Mesh, Vector3, Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three'
import { shared } from '../shaders/global.js'
import { sky } from '../lighting/atmosphere.js'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'
import { mulberry, damp } from '../core/noise.js'

let vol
/** Tileable 3D value-noise fBm, 48^3. */
function noiseVolume() {
  if (vol) return vol
  const N = 48, r = mulberry(5), out = new Float32Array(N ** 3)
  for (const [c, amp] of [[4, 0.5], [8, 0.27], [16, 0.15], [24, 0.08]]) {
    const g = Float32Array.from({ length: c ** 3 }, r), f = c / N, G = (x, y, z) => g[((z % c) * c + (y % c)) * c + (x % c)]
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [X, Y, Z] = [x * f, y * f, z * f], i = X | 0, j = Y | 0, k = Z | 0, s = t => t * t * (3 - 2 * t), u = s(X - i), v = s(Y - j), w = s(Z - k)
      const L = (a, b, t) => a + (b - a) * t
      out[(z * N + y) * N + x] += amp * L(L(L(G(i, j, k), G(i + 1, j, k), u), L(G(i, j + 1, k), G(i + 1, j + 1, k), u), v), L(L(G(i, j, k + 1), G(i + 1, j, k + 1), u), L(G(i, j + 1, k + 1), G(i + 1, j + 1, k + 1), u), v), w)
    }
  }
  vol = new Data3DTexture(Uint8Array.from(out, v => v * 255), N, N, N)
  Object.assign(vol, { format: RedFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
  return vol
}

/**
 * Ray-marched smoke plume. Density is a wind-bent cone eroded by 3D noise. Each step marches a
 * short way towards the sun for self-shadowing and uses a forward-scattering phase function.
 */
export function SmokePlume({ pos, radius = 3, height = 70, spread = 0.2, density = 0.5, color = [0.8, 0.8, 0.82], rise = 5, needsPower = true }) {
  const mesh = useMemo(() => {
    const R = radius + height * spread, lean = height * 1.05
    const size = new Vector3((lean + R) * 2, height, (lean + R) * 2)
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      defines: { STEPS: 22, LSTEPS: 2 },
      uniforms: {
        uVol: { value: noiseVolume() }, uTime: shared.uTime, uWind: shared.uWind, uSun: { value: new Vector3() }, uSunC: { value: new Color() }, uAmb: { value: new Color() },
        uP: { value: new Vector3(...pos) }, uS: { value: size }, uK: { value: [radius, spread, density, rise] }, uCol: { value: new Color(...color) }, uOn: { value: 1 }, uFog: { value: new Color() }, uFogD: { value: 0 },
      },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`precision highp sampler3D; varying vec3 vW; uniform sampler3D uVol; uniform float uTime, uOn, uFogD; uniform vec3 uWind, uSun, uSunC, uAmb, uP, uS, uCol, uFog; uniform vec4 uK;
        float dens( vec3 p ) { vec3 q = p - uP; float h = q.y / uS.y; if ( h < 0. || h > 1. ) return 0.;
          float bend = ( .10 + .95 * uWind.z ) * uS.y * h * sqrt( h ); q.xz -= uWind.xy * bend;
          float r = uK.x + uK.y * q.y; float d = length( q.xz ) / r; if ( d > 1.35 ) return 0.;
          vec3 s = vec3( q.x, q.y - uTime * uK.w, q.z ) / ( uK.x * 4.5 );
          float n = textureLod( uVol, s * .5, 0. ).r * .65 + textureLod( uVol, s * 1.37 + .3, 0. ).r * .35;
          float v = ( 1. - d ) * 1.25 + ( n - .5 ) * 3.0 - .1 - h * .35;
          return clamp( v, 0., 1. ) * uK.z * smoothstep( 1., .55, h ) * uOn * ( 1. - h * .5 ); }
        void main() { vec3 rd = normalize( vW - cameraPosition ), ro = cameraPosition; vec3 lo = uP - vec3( uS.x * .5, 0., uS.z * .5 ), hi = lo + uS;
          vec3 a = ( lo - ro ) / rd, b = ( hi - ro ) / rd; vec3 mn = min( a, b ), mx = max( a, b ); float t0 = max( max( mn.x, max( mn.y, mn.z ) ), 0. ), t1 = min( mx.x, min( mx.y, mx.z ) );
          // tighten the interval to a cylinder around the bent axis so that steps are not wasted
          vec2 mid = uP.xz + uWind.xy * ( .10 + .95 * uWind.z ) * uS.y * .45; float R = uK.x + uK.y * uS.y + ( .10 + .95 * uWind.z ) * uS.y * .56;
          vec2 oc = ro.xz - mid; float A = dot( rd.xz, rd.xz ), B = dot( oc, rd.xz ), C = dot( oc, oc ) - R * R, D = B * B - A * C; if ( D < 0. ) discard;
          D = sqrt( D ); t0 = max( t0, ( -B - D ) / A ); t1 = min( t1, ( -B + D ) / A ); if ( t1 <= t0 ) discard;
          float dt = ( t1 - t0 ) / float( STEPS ); float j = fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711, .00584 ) ) ) ); float t = t0 + dt * j;
          float mu = dot( rd, uSun ), g = .55; float ph = .35 + .9 * ( 1. - g * g ) / pow( 1. + g * g - 2. * g * mu, 1.5 ) * .25; float T = 1.; vec3 L = vec3( 0. ); float dist = t0;
          for ( int i = 0; i < STEPS; i++ ) { vec3 p = ro + rd * t; float d = dens( p );
            if ( d > .002 ) { float s = 0.;
              #if LSTEPS > 0
                for ( int k = 1; k <= LSTEPS; k++ ) s += dens( p + uSun * uK.x * .9 * float( k ) ); s *= uK.x * .9;
              #else
                s = d * uK.x * 1.2;
              #endif
              float sh = exp( -s * .55 ) * .8 + .2 * exp( -s * .12 ); vec3 c = uCol * ( uAmb * ( .75 + .35 * clamp( ( p.y - uP.y ) / uS.y, 0., 1. ) ) + uSunC * sh * ph );
              float al = 1. - exp( -d * dt * .55 ); L += T * al * c; if ( T > .5 ) dist = t; T *= 1. - al; if ( T < .02 ) break; }
            t += dt; }
          float al = 1. - T; if ( al < .003 ) discard; float f = 1. - exp( -uFogD * dist * .5 ); gl_FragColor = vec4( mix( L, uFog * al, f ), al ); }`,
    })
    const me = new Mesh(new BoxGeometry(size.x, size.y, size.z), m)
    me.position.set(pos[0], pos[1] + size.y / 2, pos[2]); me.renderOrder = 1001; me.updateMatrixWorld()
    me.userData.radius = Math.hypot(size.x, size.y) / 2
    return me
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const q = QUALITY[useStore(s => s.settings.quality)]
  useEffect(() => { const d = mesh.material.defines; d.STEPS = q.smokeSteps; d.LSTEPS = q.smokeLight; mesh.material.needsUpdate = true }, [q, mesh])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  useFrame((_, dt) => {
    const u = mesh.material.uniforms
    u.uSun.value.copy(runtime.lightDir); u.uSunC.value.copy(runtime.sunColor).multiplyScalar(Math.max(sky.sunPower, sky.moonPower) * 0.30); u.uAmb.value.copy(sky.fog).multiplyScalar(0.85)
    u.uFog.value.copy(sky.fog); u.uFogD.value = sky.fogDensity
    u.uOn.value = runtime.snap ? 1 : damp(u.uOn.value, needsPower && !useStore.getState().power ? 0 : 1, 0.5, Math.min(dt, 0.1)); mesh.visible = u.uOn.value > 0.02
  })
  return <primitive object={mesh} />
}
