import { useMemo, useEffect } from 'react'
import { BufferGeometry, BufferAttribute, MeshStandardMaterial, Mesh } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

/**
 * River and lake surface. Depth is baked per vertex from the height field: shallows are clear,
 * deep water is dark, and foam gathers along the banks. Ripples drift downstream.
 */
export function Water({ world }) {
  const mesh = useMemo(() => {
    const { level, inside } = world.def.water, f = world.field, S = 4, n = f.size / S, id = new Map(), P = [], D = [], I = []
    const vert = (i, j) => { const k = j * (n + 1) + i; if (!id.has(k)) { const x = i * S - f.size / 2, z = j * S - f.size / 2; id.set(k, P.length / 3); P.push(x, level, z); D.push(level - f.at(x, z)) } return id.get(k) }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * S - f.size / 2, z = (j + 0.5) * S - f.size / 2
      if (f.minAround(x, z, S) > level || (inside && !inside(x, z))) continue
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); I.push(a, c, b, b, c, d)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aD', new BufferAttribute(new Float32Array(D), 1)); g.setIndex(I)
    const m = patch(new MeshStandardMaterial({ roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.25 }), 'water', s => {
      s.uniforms.tW = { value: world.water }
      s.vertexShader = after(s.vertexShader, 'common', 'attribute float aD; varying float vD; varying vec3 vWP;'); s.vertexShader = after(s.vertexShader, 'begin_vertex', 'vD = aD; vWP = position;')
      s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'varying float vD; varying vec3 vWP; uniform sampler2D tW;')
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        vec2 fl = vec2( .02, .16 ) * uTime; vec2 p = vWP.xz;
        vec3 w1 = texture2D( tW, p * .045 + fl * .30 ).rgb, w2 = texture2D( tW, p.yx * .11 + vec2( fl.y, -fl.x ) * .5 ).rgb, w3 = texture2D( tW, p * .33 + fl * .9 ).rgb;
        vec2 rip = ( w1.xy * 2. - 1. ) * .30 + ( w2.xy * 2. - 1. ) * .32 + ( w3.xy * 2. - 1. ) * .22 / ( 1. + length( vFogRay ) * .06 ); rip *= ( .22 + .8 * uWind.z + uWet * .3 ) / ( 1. + length( vFogRay ) * .012 );
        vec3 wn = normalize( vec3( rip.x, 1., -rip.y ) ); float d = max( vD, 0. ); vec3 V = -normalize( vFogRay ); float fr = pow( 1. - max( dot( V, wn ), 0. ), 4. );
        vec3 col = mix( vec3( .075, .105, .075 ), vec3( .008, .028, .030 ), smoothstep( 0., 2.6, d ) );
        float fo = smoothstep( .55, .05, d + ( w2.b - .5 ) * .7 ) * smoothstep( .42, .62, w3.b * .6 + w1.b * .5 ) * .75; col = mix( col, vec3( .62, .66, .64 ), fo );
        diffuseColor = vec4( col, clamp( smoothstep( .0, .25, vD ) * ( .45 + smoothstep( 0., 2., d ) * .5 + fr * .6 ) + fo * .5, 0., .98 ) );`)
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize( mat3( viewMatrix ) * wn );').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .05 + min( length( vFogRay ) * .0011, .22 ), .8, fo );')
    })
    const me = new Mesh(g, m); me.receiveShadow = true; me.renderOrder = 3
    return me
  }, [world])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  return <primitive object={mesh} />
}
