import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial, Color, DoubleSide, Mesh, AdditiveBlending, NormalBlending } from 'three'
import { shared, GLSL_NOISE } from '../shaders/global.js'
import { sky } from '../lighting/atmosphere.js'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'

/**
 * Instanced GPU particles. Positions are computed entirely in the vertex shader inside a box that
 * wraps around the camera, so one draw call covers the whole world and the CPU does no work.
 */
function field(count, uniforms, vertex, fragment, opts = {}) {
  const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1)
  g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv)
  const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random()
  g.setAttribute('seed', new InstancedBufferAttribute(s, 4)); g.instanceCount = count
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false, blending: opts.add ? AdditiveBlending : NormalBlending,
    uniforms: { uTime: shared.uTime, uWind: shared.uWind, uAmount: { value: 1 }, uLight: { value: new Color() }, uSunC: { value: new Color() }, uSunDir: shared.uSunDir, ...uniforms },
    vertexShader: `attribute vec4 seed; uniform float uTime, uAmount; uniform vec3 uWind; varying vec2 vUv; varying vec4 vS; varying float vA; varying vec3 vRay;
      vec3 wrap( vec3 p, vec3 b ) { return mod( p - cameraPosition + b * .5, b ) - b * .5 + cameraPosition; }
      mat3 rotv( vec3 a, float t ) { a = normalize( a ); float s = sin( t ), c = cos( t ), k = 1. - c; return mat3( k*a.x*a.x+c, k*a.x*a.y-a.z*s, k*a.z*a.x+a.y*s, k*a.x*a.y+a.z*s, k*a.y*a.y+c, k*a.y*a.z-a.x*s, k*a.z*a.x-a.y*s, k*a.y*a.z+a.x*s, k*a.z*a.z+c ); }
      void main() { vUv = uv; vS = seed; vA = 1.; vec3 w; ${vertex} vRay = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4( w, 1. ); }`,
    fragmentShader: `uniform vec3 uLight, uSunC, uSunDir; uniform float uTime, uAmount; varying vec2 vUv; varying vec4 vS; varying float vA; varying vec3 vRay; ${GLSL_NOISE}
      void main() { float mu = pow( max( dot( normalize( vRay ), uSunDir ), 0. ), 6. ); ${fragment} }`,
  })
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1002
  return mesh
}

const RAIN_V = /* glsl */`
  vec3 b = vec3( 36., 26., 36. ); float sp = 13. + seed.w * 5.;
  vec3 vel = vec3( uWind.x * uWind.z * 7., -sp, uWind.y * uWind.z * 7. );
  vec3 c = wrap( seed.xyz * b + vel * uTime, b );
  vec3 dir = normalize( vel ), side = normalize( cross( dir, c - cameraPosition ) );
  float len = .5 + seed.w * .5; w = c + dir * position.y * len + side * position.x * .011;
  vA = step( seed.x * .97 + seed.y * .03, uAmount ) * smoothstep( .6, 2.5, length( c - cameraPosition ) );`
const RAIN_F = 'gl_FragColor = vec4( uLight * 1.7 + uSunC * mu, vA * .28 * smoothstep( 0., .3, vUv.y ) * ( 1. - vUv.y * .6 ) );'

const MOTE_V = /* glsl */`
  vec3 b = vec3( 34., 12., 34. ); float gust = .5 + .5 * sin( uTime * .7 + seed.x * 6.28 );
  vec3 d = vec3( uWind.x, .02 - .06 * seed.y, uWind.y ) * uTime * ( .35 + uWind.z * 9. * ( .6 + seed.w ) );
  vec3 c = wrap( seed.xyz * b + d + vec3( sin( uTime * .6 + seed.z * 9. ), sin( uTime * .9 + seed.x * 7. ), cos( uTime * .5 + seed.y * 8. ) ) * .35 * gust, b );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  float s = mix( .006, .022, seed.w * seed.w ); w = c + ( right * position.x + up * position.y ) * s;
  float r = length( c - cameraPosition ); vA = smoothstep( .5, 1.6, r ) * smoothstep( 17., 9., r );`
const MOTE_F = 'float a = smoothstep( .5, .1, length( vUv - .5 ) ); gl_FragColor = vec4( uLight * 1.1 + uSunC * ( .25 + 1.6 * mu ), a * vA * uAmount * .55 );'

const LEAF_V = /* glsl */`
  vec3 b = vec3( 46., 14., 46. ); float fall = .5 + seed.w * .7;
  vec3 c = wrap( seed.xyz * b + vec3( uWind.x * uWind.z * 5., -fall, uWind.y * uWind.z * 5. ) * uTime + vec3( sin( uTime * 1.3 + seed.x * 20. ), 0., cos( uTime * 1.1 + seed.z * 20. ) ) * .6, b );
  float s = .05 + .05 * seed.y; w = c + rotv( seed.xyz - .5 + .01, uTime * ( 1.5 + 3. * seed.w ) + seed.x * 6. ) * vec3( position.x * s, 0., position.y * s * 1.6 );
  vA = step( seed.w, uAmount );`
const LEAF_F = `vec2 q = vUv - .5; float e = length( vec2( q.x * ( 1.5 + abs( q.y ) * 2.4 ), q.y ) ); if ( e > .46 || vA < .5 ) discard;
  vec3 c = mix( vec3( .20, .22, .05 ), vec3( .38, .19, .05 ), vS.y ) * ( .75 + .5 * step( abs( q.x ), .03 ) ); gl_FragColor = vec4( c * ( uLight * 2.2 + uSunC * ( .5 + mu ) ), 1. );`

const SAND_V = /* glsl */`
  vec3 b = vec3( 60., 1., 60. ); vec3 vel = vec3( uWind.x, 0., uWind.y ) * ( 3. + uWind.z * 13. ) * ( .8 + seed.w * .5 );
  vec3 c = wrap( vec3( seed.x, 0., seed.z ) * b + vel * uTime, b ); 
  float gy = cameraPosition.y - 1.65 + seed.y * seed.y * ( .4 + uWind.z * 1.8 );
  c.y = gy; vec3 dir = normalize( vel + 1e-4 ), side = normalize( cross( dir, c - cameraPosition ) );
  float L = 1.6 + 3. * seed.w; w = c + dir * position.x * L + vec3( 0., 1., 0. ) * position.y * ( .10 + .5 * seed.y );
  vA = smoothstep( 1.5, 5., length( c - cameraPosition ) ) * smoothstep( 30., 18., length( c - cameraPosition ) );`
const SAND_F = `float n = vnoise( vUv * vec2( 5., 2. ) + vS.xy * 40. + vec2( -uTime * 2., 0. ) ); float a = smoothstep( 0., .4, vUv.x ) * smoothstep( 1., .6, vUv.x ) * smoothstep( .5, .1, abs( vUv.y - .5 ) );
  gl_FragColor = vec4( vec3( .85, .66, .46 ) * ( uLight * 1.6 + uSunC * ( .5 + mu ) ), a * n * vA * .20 * uAmount );`

export function AmbientParticles({ world }) {
  const q = QUALITY[useStore(s => s.settings.quality)]
  const set = useMemo(() => {
    const k = world.def.particles ?? {}
    const out = [
      { m: field(q.rain, {}, RAIN_V, RAIN_F), amount: () => runtime.wx.rain },
      { m: field(q.motes, {}, MOTE_V, MOTE_F), amount: () => (1 - runtime.wx.rain) * (k.motes ?? 0.6) * (1 + runtime.wx.dust) * Math.max(0.1, 1 - runtime.night) },
    ]
    if (k.leaves) out.push({ m: field(Math.round(q.motes * 0.35), {}, LEAF_V, LEAF_F), amount: () => 0.25 + runtime.wx.wind * 0.75 })
    if (k.sand) out.push({ m: field(Math.round(q.motes * 0.6), {}, SAND_V, SAND_F), amount: () => (runtime.wx.wind * 1.1 + runtime.wx.dust * 1.4) * k.sand * (1 - runtime.wx.rain) })
    return out
  }, [q, world])
  useEffect(() => () => set.forEach(s => { s.m.geometry.dispose(); s.m.material.dispose() }), [set])
  useFrame(() => {
    for (const { m, amount } of set) {
      const u = m.material.uniforms, a = amount(); m.visible = a > 0.01; u.uAmount.value = a
      u.uLight.value.copy(sky.fog).multiplyScalar(0.9); u.uSunC.value.copy(sky.sun).multiplyScalar(sky.sunPower * 0.16)
    }
  })
  return <>{set.map((s, i) => <primitive key={i} object={s.m} />)}</>
}
