import { MeshPhysicalMaterial, MeshStandardMaterial, DoubleSide, Color } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

let set
/** Clear-coated paint with road dust that builds up along the sills. */
export function carMaterials() {
  if (set) return set
  const paint = patch(new MeshPhysicalMaterial({ metalness: 0.35, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, side: DoubleSide }), 'carpaint', s => {
    s.vertexShader = after(s.vertexShader, 'common', 'varying vec3 vL;')
    s.vertexShader = after(s.vertexShader, 'begin_vertex', 'vL = position;')
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'varying vec3 vL;')
    s.fragmentShader = after(s.fragmentShader, 'color_fragment', /* glsl */`
      float dn = texture2D( uNoise, vL.zy * .35 + vL.x * .2 ).g; float dirt = clamp( smoothstep( 1.05, .25, vL.y + ( dn - .5 ) * .9 ) * .5 + smoothstep( .62, .8, dn ) * .08, 0., 1. ) * ( 1. - uWet * .8 );
      diffuseColor.rgb = mix( diffuseColor.rgb, uDustColor * .75, dirt * .8 );`)
    s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = mix( roughnessFactor, .95, dirt );')
    s.fragmentShader = after(s.fragmentShader, 'lights_physical_fragment', 'material.clearcoat *= 1. - dirt;')
  })
  const lamp = (c, k, day) => {
    const m = new MeshStandardMaterial({ color: new Color(c).multiplyScalar(0.35), roughness: 0.15, emissive: c, emissiveIntensity: k })
    return patch(m, 'carlamp' + day, s => { s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', `totalEmissiveRadiance *= mix( ${day.toFixed(2)}, 1., uNight );`) })
  }
  return (set = {
    paint,
    glass: new MeshPhysicalMaterial({ color: 0x07090b, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, side: DoubleSide }),
    trim: new MeshStandardMaterial({ color: 0x111214, roughness: 0.75, side: DoubleSide }),
    head: lamp(0xfff2da, 9, 0.12), tail: lamp(0xff1a10, 5, 0.1),
    tyre: new MeshStandardMaterial({ color: 0x101011, roughness: 0.92 }),
    rim: new MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.32, metalness: 0.9, side: DoubleSide }),
  })
}
