import { Tree } from '@dgreenheck/ez-tree'
import { MeshStandardMaterial, MeshBasicMaterial, DoubleSide, OrthographicCamera, Scene, Mesh, WebGLRenderTarget, SRGBColorSpace, Color, PlaneGeometry, LinearMipmapLinearFilter, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch, after } from '../shaders/global.js'

// Species are grown by ez-tree from a preset, simplified for real-time use and scaled to metres.
const SPECIES = {
  spruce: { preset: 'Pine Large', height: 21, tint: [0.36, 0.45, 0.30], edit: o => { o.branch.sections[0] = 9; o.branch.segments[0] = 7; o.branch.sections[1] = 4; o.branch.segments[1] = 3; o.branch.children[0] = 78; o.branch.children[1] = 0; o.branch.levels = 1; o.leaves.count = 22; o.leaves.size *= 1.25; o.leaves.billboard = 'double' } },
  fir: { preset: 'Pine Medium', height: 15, tint: [0.33, 0.45, 0.29], edit: o => { o.branch.sections[0] = 8; o.branch.segments[0] = 6; o.branch.sections[1] = 4; o.branch.segments[1] = 3; o.branch.children[0] = 64; o.leaves.count = 24; o.leaves.size *= 1.35 } },
  oak: { preset: 'Oak Medium', height: 13, tint: [0.50, 0.58, 0.32], edit: o => { o.branch.sections[2] = 4; o.branch.sections[3] = 3; o.leaves.count = 13; o.leaves.size *= 1.25 } },
  aspen: { preset: 'Aspen Medium', height: 11, tint: [0.58, 0.66, 0.36], edit: o => { o.branch.sections[1] = 5; o.branch.sections[2] = 3; o.branch.segments[2] = 3; o.leaves.count = 16; o.leaves.size *= 1.25 } },
  ash: { preset: 'Ash Medium', height: 10, tint: [0.62, 0.70, 0.42], edit: o => { o.branch.levels = 2; o.branch.sections[1] = 5; o.branch.sections[2] = 3; o.branch.segments[1] = 4; o.branch.segments[2] = 3; o.branch.children[1] = 6; o.leaves.count = 22; o.leaves.size *= 1.5 } },
  scrub: { preset: 'Bush 1', height: 1.2, tint: [0.62, 0.50, 0.42], edit: o => { o.branch.levels = 2; o.branch.sections[1] = 4; o.branch.sections[2] = 3; o.branch.segments[1] = 3; o.branch.segments[2] = 3; o.leaves.count = 8; o.leaves.size *= 0.7 } },
  bush: { preset: 'Bush 1', height: 1.7, tint: [0.55, 0.66, 0.36], edit: o => { o.branch.levels = 2; o.branch.sections[1] = 4; o.branch.sections[2] = 3; o.branch.segments[1] = 3; o.branch.segments[2] = 3; o.leaves.count = 16 } },
}

const ready = async t => { for (let i = 0; i < 200 && !(t.image?.complete && t.image.naturalWidth); i++) await new Promise(r => setTimeout(r, 25)); return t }

const SWAY = /* glsl */`
  { mat4 im = mat4( 1. );
    #ifdef USE_INSTANCING
      im = instanceMatrix;
    #endif
    float ph = im[3].x * .13 + im[3].z * .17, hy = position.y * length( im[1].xyz ); float k = uWind.z * uWind.z;
    float s = sin( uTime * 1.1 + ph ) * .6 + sin( uTime * 2.3 + ph * 1.7 ) * .3 + .5; vec3 off = vec3( uWind.x, 0., uWind.y ) * s * hy * hy * .0016 * ( .15 + k * 1.6 );
    #ifdef LEAF
      off += normal * sin( uTime * ( 2. + 5. * uWind.z ) + position.x * 3. + position.z * 4. + ph * 9. ) * ( .012 + .07 * uWind.z );
    #endif
    transformed += ( off * mat3( im ) ) / dot( im[0].xyz, im[0].xyz ); }`
const FLAT_NORMAL = 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'
/** Sunlight passing through leaves when looking towards the sun. */
const TRANSLUCENT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
    { float back = pow( max( dot( normalize( vViewPosition ), -directionalLights[0].direction ), 0. ), 3. ); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * ( back * .30 + .045 ) * vec3( 1.1, 1.15, .5 ); }
  #endif`

const cache = new Map()
export function loadTree(name, gl) {
  if (!cache.has(name)) cache.set(name, make(name, gl))
  return cache.get(name)
}

async function make(name, gl) {
  const s = SPECIES[name], t = new Tree()
  t.loadPreset(s.preset); s.edit(t.options); t.generate()
  const leafMap = await ready(t.leavesMesh.material.map), barkMap = await ready(t.branchesMesh.material.map)
  const bark = t.branchesMesh.geometry, leaf = t.leavesMesh.geometry
  leaf.computeBoundingBox()
  const k = s.height / leaf.boundingBox.max.y
  bark.scale(k, k, k); leaf.scale(k, k, k)
  // leaf normals point away from the crown so that the canopy shades as one volume
  const p = leaf.attributes.position, n = leaf.attributes.normal, c = new Vector3()
  for (let i = 0; i < p.count; i++) { c.set(p.getX(i), (p.getY(i) - s.height * 0.45) * 0.55 + s.height * 0.12, p.getZ(i)).normalize(); n.setXYZ(i, c.x * 0.8 + n.getX(i) * 0.35, c.y * 0.8 + 0.25, c.z * 0.8 + n.getZ(i) * 0.35) }
  leaf.computeBoundingBox()

  const tint = new Color(...s.tint)
  const leafMat = patch(new MeshStandardMaterial({ map: leafMap, alphaTest: 0.42, side: DoubleSide, roughness: 0.72, color: tint, envMapIntensity: 0.9 }), 'leaf', sh => {
    sh.vertexShader = after('#define LEAF\n' + sh.vertexShader, 'fog_pars_vertex', 'uniform float uTime; uniform vec3 uWind;'); sh.vertexShader = after(sh.vertexShader, 'begin_vertex', SWAY)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', FLAT_NORMAL)
    sh.fragmentShader = after(sh.fragmentShader, 'lights_fragment_end', TRANSLUCENT)
  })
  const barkMat = patch(new MeshStandardMaterial({ map: barkMap, roughness: 0.95, color: 0x7d7b76 }), 'bark', sh => {
    sh.vertexShader = after(sh.vertexShader, 'fog_pars_vertex', 'uniform float uTime; uniform vec3 uWind;'); sh.vertexShader = after(sh.vertexShader, 'begin_vertex', SWAY)
  })
  return { name, bark, leaf, leafMat, barkMat, height: s.height, impostor: bake(gl, bark, leaf, barkMap, leafMap, tint) }
}

/** Photograph the grown tree into a texture and build a crossed-quad stand-in for distance. */
function bake(gl, bark, leaf, barkMap, leafMap, tint) {
  const b = leaf.boundingBox, w = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.03, h = b.max.y * 1.02
  const rt = new WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, colorSpace: SRGBColorSpace })
  const scene = new Scene(), cam = new OrthographicCamera(-w, w, h, 0, -100, 100)
  const m1 = new MeshBasicMaterial({ map: barkMap, color: 0x8a8078, fog: false, toneMapped: false }), m2 = new MeshBasicMaterial({ map: leafMap, alphaTest: 0.35, side: DoubleSide, color: tint, fog: false, toneMapped: false })
  // darken inner foliage a little for depth
  m2.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 g = floor( vLp * 1.6 ); float h = fract( sin( dot( g, vec3( 12.9, 78.2, 37.7 ) ) ) * 43758.5 ), h2 = fract( sin( dot( floor( vLp * .55 ), vec3( 39.3, 11.1, 83.1 ) ) ) * 24634.6 ); diffuseColor.rgb *= ( .35 + .55 * h + .45 * h2 ); }\ndiffuseColor.rgb *= mix( .28, .95, smoothstep( -${(w * 0.5).toFixed(2)}, ${(w * 0.8).toFixed(2)}, vLp.z + vLp.y * .06 ) );`) }
  scene.add(new Mesh(bark, m1), new Mesh(leaf, m2))
  const old = gl.getRenderTarget(), cc = new Color(), ca = gl.getClearAlpha(), tm = gl.toneMapping; gl.getClearColor(cc)
  gl.setRenderTarget(rt); gl.setClearColor(new Color(...tint.toArray()).multiplyScalar(0.12), 0); gl.toneMapping = 0; gl.clear(); gl.render(scene, cam)
  gl.setRenderTarget(old); gl.setClearColor(cc, ca); gl.toneMapping = tm
  m1.dispose(); m2.dispose()
  const quad = r => { const q = new PlaneGeometry(w * 2, h).translate(0, h / 2, 0), P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < 4; i++) { const x = P.getX(i) / w; N.setXYZ(i, x * 0.4, P.getY(i) > 0 ? 0.8 : 0.35, 0.45) } return q.rotateY(r) }
  const geo = mergeGeometries([quad(0), quad(Math.PI / 2), quad(Math.PI / 4)])
  const mat = patch(new MeshStandardMaterial({ map: rt.texture, alphaTest: 0.5, side: DoubleSide, roughness: 0.9, envMapIntensity: 0.9 }), 'impostor', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', FLAT_NORMAL); sh.fragmentShader = after(sh.fragmentShader, 'lights_fragment_end', TRANSLUCENT) })
  return { geo, mat }
}
