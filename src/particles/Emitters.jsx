import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial, Color, Mesh, AdditiveBlending, DynamicDrawUsage } from 'three'
import { shared, GLSL_NOISE } from '../shaders/global.js'
import { sky } from '../lighting/atmosphere.js'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'

const quad = () => { const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); return g }

/** Dust thrown up by tyres and boots: a ring buffer of lit, noise-eroded billboards. */
export function DustPuffs() {
  const N = 140
  const o = useMemo(() => {
    const g = quad(), a = new InstancedBufferAttribute(new Float32Array(N * 4), 4), b = new InstancedBufferAttribute(new Float32Array(N * 4), 4)
    a.setUsage(DynamicDrawUsage); b.setUsage(DynamicDrawUsage); g.setAttribute('aP', a); g.setAttribute('aQ', b); g.instanceCount = N
    for (let i = 0; i < N; i++) a.array[i * 4 + 3] = -100
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { uTime: shared.uTime, uWind: shared.uWind, uDust: shared.uDustColor, uAmb: { value: new Color() }, uSunC: { value: new Color() } },
      vertexShader: /* glsl */`attribute vec4 aP, aQ; uniform float uTime; uniform vec3 uWind; varying vec2 vUv; varying float vA, vN, vG;
        void main() { float t = uTime - aP.w, L = 2.6; float k = t / L; vUv = uv; vN = aQ.z; vG = aQ.w; vA = k < 0. || k > 1. ? 0. : aQ.y * smoothstep( 0., .06, k ) * ( 1. - k ) * ( 1. - k );
        vec3 c = aP.xyz + vec3( uWind.x * uWind.z * 2., .55, uWind.y * uWind.z * 2. ) * t * ( 1. - .3 * k ); float s = aQ.x * ( .5 + 2.6 * sqrt( max( k, 0. ) ) );
        vec4 v = viewMatrix * vec4( c, 1. ); float r = aQ.z * 6.28 + t * ( aQ.z - .5 ); v.xy += mat2( cos( r ), sin( r ), -sin( r ), cos( r ) ) * position.xy * s * step( 1e-4, vA ); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 uDust, uAmb, uSunC; varying vec2 vUv; varying float vA, vN, vG; ${GLSL_NOISE}
        void main() { vec2 q = vUv - .5; float d = length( q ) * 2.; float n = fbm2( vUv * 3.4 + vN * 50., 4 ); float a = smoothstep( 1., .15, d + ( n - .5 ) * 1.1 ) * vA; if ( a < .004 ) discard;
        vec3 c = mix( vec3( .55 ), uDust * 1.5, vG ) * ( uAmb + uSunC * ( .55 + .7 * ( vUv.y - .5 ) + .5 * ( n - .5 ) ) ); gl_FragColor = vec4( c, a ); }`,
    })
    const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1001
    let i = 0
    const emit = (x, y, z, size, alpha, ground = 1) => {
      if (alpha <= 0.01) return
      a.setXYZW(i, x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, shared.uTime.value); b.setXYZW(i, size, alpha, Math.random(), ground)
      a.needsUpdate = b.needsUpdate = true; i = (i + 1) % N
    }
    return { mesh, emit }
  }, [])
  useEffect(() => { runtime.puffs = o; return () => { runtime.puffs = null; o.mesh.geometry.dispose(); o.mesh.material.dispose() } }, [o])
  useFrame(() => { const u = o.mesh.material.uniforms; u.uAmb.value.copy(sky.fog).multiplyScalar(1.1); u.uSunC.value.copy(sky.sun).multiplyScalar(sky.sunPower * 0.2) })
  return <primitive object={o.mesh} />
}

/** Welding and grinding sparks, or campfire embers: ballistic streaks solved in the vertex shader. */
export function Sparks({ points, count = 90, embers = false }) {
  const mesh = useMemo(() => {
    const n = points.length * count, g = quad(), o = new Float32Array(n * 3), s = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) { o.set(points[(i / count) | 0], i * 3); for (let k = 0; k < 4; k++) s[i * 4 + k] = Math.random() }
    g.setAttribute('aO', new InstancedBufferAttribute(o, 3)); g.setAttribute('seed', new InstancedBufferAttribute(s, 4)); g.instanceCount = n
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, uniforms: { uTime: shared.uTime, uOn: { value: 1 }, uWind: shared.uWind },
      vertexShader: /* glsl */`attribute vec3 aO; attribute vec4 seed; uniform float uTime, uOn; uniform vec3 uWind; varying float vK, vS; varying vec2 vUv;
        void main() { vUv = uv; vS = seed.w; float L = ${embers ? '2.2 + seed.w * 1.6' : '.35 + seed.w * .55'}; float t = mod( uTime + seed.x * 9.7, L ); vK = t / L;
        float cyc = floor( ( uTime + seed.x * 9.7 ) / L ); float burst = ${embers ? '1.' : 'step( .35, fract( sin( floor( uTime * .8 + aO.x ) * 91.7 ) * 437.5 ) )'};
        float an = fract( seed.y + cyc * .618 ) * 6.283; float sp = ${embers ? '.25 + .3 * seed.z' : '1.5 + 4.5 * seed.z'};
        vec3 v0 = vec3( cos( an ) * sp, ${embers ? '1.1 + seed.w' : 'seed.w * 3.2 - .4'}, sin( an ) * sp ); vec3 acc = ${embers ? 'vec3( uWind.x * uWind.z, .1, uWind.y * uWind.z )' : 'vec3( 0., -9.8, 0. )'};
        vec3 p = aO + v0 * t + .5 * acc * t * t; vec3 vel = v0 + acc * t;
        ${embers ? 'p.xz += vec2( sin( t * 3. + seed.x * 20. ), cos( t * 2.6 + seed.z * 20. ) ) * .12;' : ''}
        vec4 a = viewMatrix * vec4( p, 1. ), b = viewMatrix * vec4( p - vel * ${embers ? '.012' : '.022'}, 1. ); vec2 d = normalize( a.xy - b.xy + 1e-5 ); vec4 q = mix( b, a, uv.y ); q.xy += vec2( -d.y, d.x ) * position.x * ${embers ? '.014' : '.012'};
        gl_Position = uOn * burst < .5 ? vec4( 2., 2., 2., 1. ) : projectionMatrix * q; }`,
      fragmentShader: 'varying float vK, vS; varying vec2 vUv; void main() { gl_FragColor = vec4( mix( vec3( 16., 9., 3.5 ), vec3( 9., 1.6, .2 ), vK ) * ( 1. - vK ) * ( .5 + vS ), 1. ) * smoothstep( .5, .1, abs( vUv.x - .5 ) ); }',
    })
    const me = new Mesh(g, m); me.frustumCulled = false; me.renderOrder = 1003
    return me
  }, [points, count, embers])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  useFrame(() => { mesh.material.uniforms.uOn.value = useStore.getState().power ? 1 : 0 })
  return <primitive object={mesh} />
}
