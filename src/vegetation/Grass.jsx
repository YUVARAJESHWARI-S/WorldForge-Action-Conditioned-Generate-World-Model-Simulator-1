import { useMemo, useEffect } from 'react'
import { InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, DataTexture, RGFormat, FloatType, NearestFilter, MeshStandardMaterial, DoubleSide, Mesh, Color } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'
import { runtime } from '../core/runtime.js'

/**
 * Grass blades live in a patch that wraps around the camera. The vertex shader looks up ground
 * height and density in a float texture made from the height field, so nothing is uploaded per frame.
 */
export function Grass({ world }) {
  const q = QUALITY[useStore(s => s.settings.quality)], g = world.def.grass
  const map = useMemo(() => {
    const { n, step, size, data } = world.field, a = new Float32Array(n * n * 2), N = [0, 1, 0]
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = i * step - size / 2, z = j * step - size / 2
      world.field.normal(x, z, N); a[k * 2] = data[k]; a[k * 2 + 1] = world.grassBlocked(x, z) ? 0 : world.def.mask(x, z, data[k], N[1])[1]
    }
    const t = new DataTexture(a, n, n, RGFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true
    return t
  }, [world])
  const mesh = useMemo(() => {
    const geo = new InstancedBufferGeometry(), P = [], I = [], count = Math.round(q.grass * (g.density ?? 1))
    // a tuft of seven tapered blades
    for (let b = 0; b < 7; b++) for (let s = 0; s <= 3; s++) { const w = [1, 0.85, 0.55, 0.04][s]; P.push(-w, s / 3, b, w, s / 3, b); if (s < 3) { const k = b * 8 + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } }
    geo.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array(P.length).fill(0.577), 3)); geo.setIndex(I)
    const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random()
    geo.setAttribute('seed', new InstancedBufferAttribute(s, 4)); geo.instanceCount = count
    const m = patch(new MeshStandardMaterial({ roughness: 0.75, side: DoubleSide, envMapIntensity: 0.8 }), 'grass', sh => {
      Object.assign(sh.uniforms, { uMap: { value: map }, uF: { value: [world.field.size, world.field.n, q.grassRadius, g.height ?? 0.4] }, uC0: { value: new Color(...g.root) }, uC1: { value: new Color(...g.tip) }, uC2: { value: new Color(...g.dry) }, uFeet: { value: runtime.pos } })
      sh.vertexShader = after(sh.vertexShader, 'fog_pars_vertex', 'uniform float uTime; uniform vec3 uWind, uFeet; uniform sampler2D uNoise, uMap; uniform vec4 uF; attribute vec4 seed; varying vec3 vG;')
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */`
        float R = uF.z, W = R * 2.; vec2 c = mod( seed.xy * W - cameraPosition.xz + R, W ) - R; vec2 wp = c + cameraPosition.xz; float dist = length( c );
        vec2 tx = ( wp / uF.x + .5 ) * ( uF.y - 1. ); ivec2 ti = ivec2( clamp( floor( tx ), vec2( 0. ), vec2( uF.y - 2. ) ) ); vec2 tf = clamp( tx - vec2( ti ), 0., 1. );
        vec2 a = texelFetch( uMap, ti, 0 ).rg, b = texelFetch( uMap, ti + ivec2( 1, 0 ), 0 ).rg, e = texelFetch( uMap, ti + ivec2( 0, 1 ), 0 ).rg, d = texelFetch( uMap, ti + ivec2( 1, 1 ), 0 ).rg;
        vec2 hm = tf.x + tf.y < 1. ? a + ( b - a ) * tf.x + ( e - a ) * tf.y : d + ( e - d ) * ( 1. - tf.x ) + ( b - d ) * ( 1. - tf.y );
        vec3 pn = texture2D( uNoise, wp * .021 ).rgb; float grow = hm.y * smoothstep( .25, .55, pn.g * .6 + pn.b * .2 + hm.y * .35 ) ; float keep = step( seed.z, grow ) * step( length( c ), R );
        float H = uF.w * ( .45 + .9 * seed.w * seed.w + .5 * pn.r ) * keep * smoothstep( R, R * .72, dist ) * smoothstep( .35, 1.1, length( vec3( c, cameraPosition.y - hm.x - .3 ) ) ) * step( -500., hm.x );
        float an = seed.w * 40. + position.z * 2.1; vec2 dir = vec2( cos( an ), sin( an ) ), fan = vec2( cos( position.z * 2.1 + seed.x * 30. ), sin( position.z * 2.1 + seed.x * 30. ) );
        float spread = .03 + .20 * fract( position.z * .618 + seed.x ); H *= .6 + .7 * fract( position.z * .377 + seed.y ); float t = position.y, wide = ( .0052 + .012 * smoothstep( 6., R, dist ) ) * ( .7 + seed.x );
        float gust = texture2D( uNoise, wp * .012 - uWind.xy * uTime * ( .02 + .05 * uWind.z ) ).g; vec2 lean = fan * ( .25 + .45 * seed.z ) + uWind.xy * ( ( gust - .35 ) * ( .5 + 2.6 * uWind.z ) + sin( uTime * 3. + seed.x * 40. ) * .05 );
        vec2 fd = wp - uFeet.xz; float tread = smoothstep( .75, .1, length( fd ) ); lean += normalize( fd + 1e-3 ) * tread * 1.6; H *= 1. - .55 * tread;
        vec3 gp = vec3( wp.x + dir.y * position.x * wide + fan.x * spread + lean.x * H * t * t * .8, hm.x + H * t * ( 1. - .16 * t * dot( lean, lean ) ) - .02, wp.y - dir.x * position.x * wide + fan.y * spread + lean.y * H * t * t * .8 );
        if ( keep < .5 ) gp = vec3( 0., -9999., 0. );
        vG = vec3( t, pn.r * .6 + fract( seed.w + position.z * .29 ) * .5, fract( seed.x + position.z * .37 ) );
        vec3 objectNormal = normalize( vec3( dir.x * .35 + lean.x * .3, 1., dir.y * .35 + lean.y * .3 ) );`)
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = gp;')
      sh.fragmentShader = after(sh.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'uniform vec3 uC0, uC1, uC2; varying vec3 vG;')
      sh.fragmentShader = after(sh.fragmentShader, 'map_fragment', 'diffuseColor.rgb = mix( uC0, mix( uC1, uC2, smoothstep( .45, .95, vG.y ) ), vG.x ) * ( .75 + .5 * vG.z );')
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      sh.fragmentShader = after(sh.fragmentShader, 'lights_fragment_end', /* glsl */`
        reflectedLight.indirectDiffuse *= .35 + .65 * vG.x; reflectedLight.directDiffuse *= .4 + .6 * vG.x; reflectedLight.directSpecular *= .35;
        #if NUM_DIR_LIGHTS > 0
          { float back = pow( max( dot( normalize( vViewPosition ), -directionalLights[0].direction ), 0. ), 3. ); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back * .28 * vG.x; }
        #endif`)
    })
    const me = new Mesh(geo, m); me.frustumCulled = false; me.receiveShadow = true
    return me
  }, [map, q, g, world])
  useEffect(() => () => map.dispose(), [map])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  return <primitive object={mesh} />
}
