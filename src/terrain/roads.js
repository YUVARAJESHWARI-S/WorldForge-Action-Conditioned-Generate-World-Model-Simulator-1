import { BufferGeometry, BufferAttribute, MeshStandardMaterial, Mesh } from 'three'
import { smoothPath, nearestOnPath } from '../core/noise.js'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

const mats = {}
function roadMaterial(kind, tex, scale) {
  if (mats[kind]) return mats[kind]
  const m = new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  m.defines = { ...m.defines, WF_GROUND: kind === 'asphalt' ? '1.00' : '0.90' }
  return (mats[kind] = patch(m, 'road-' + kind, s => {
    Object.assign(s.uniforms, { tC: { value: tex.c }, tN: { value: tex.n }, uRS: { value: 1 / scale } })
    s.vertexShader = after(s.vertexShader, 'common', 'attribute vec4 aR; varying vec4 vR; varying vec3 vWP;'); s.vertexShader = after(s.vertexShader, 'begin_vertex', 'vR = aR; vWP = position;')
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'varying vec4 vR; varying vec3 vWP; uniform sampler2D tC, tN; uniform float uRS;')
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      vec2 ruv = vec2( vWP.x, -vWP.z ) * uRS; vec3 rc = texture2D( tC, ruv ).rgb, rn = texture2D( tN, ruv ).rgb;
      vec3 n1 = texture2D( uNoise, vWP.xz * .021 ).rgb, n2 = texture2D( uNoise, vWP.xz * .17 ).rgb;
      float lat = vR.x, half_ = vR.y, along = vR.z; float ed = half_ - abs( lat );
      float a = smoothstep( .0, ${kind === 'asphalt' ? '.35' : '1.3'}, ed + ( n2.r - .5 ) * ${kind === 'asphalt' ? '.7' : '1.8'} - .1 );
      float track = exp( -pow( ( abs( abs( lat ) - half_ * .5 ) - .85 ) * 1.6, 2. ) );
      ${kind === 'asphalt' ? /* glsl */`
      rc *= 1.3 * ( .82 + .45 * n1.g - .12 * track ); float rr = rn.b - .10 * track;
      if ( vR.w > .5 ) { float w = fwidth( lat ) + .01; float dash = step( fract( along / 9. ), .42 ); float line = smoothstep( .07 + w, .07, abs( lat ) ) * dash + smoothstep( .06 + w, .06, abs( abs( lat ) - half_ + .55 ) );
        line *= smoothstep( .62, .5, n2.b * .5 + n1.b * .25 + n2.g * .25 ); rc = mix( rc, vec3( .62, .60, .55 ), line * .85 ); }
      float dst = smoothstep( .9, .0, ed + ( n1.r - .5 ) * 2. ) * .8 + smoothstep( .58, .8, n1.r ) * .5; rc = mix( rc, uDustColor * .8, clamp( dst, 0., .85 ) ); rr = mix( rr, .96, clamp( dst, 0., 1. ) );`
      : 'rc = mix( rc, uDustColor * .85, .45 * n1.g + .35 * track ); rc *= 1. - .18 * track; float rr = .95;'}
      diffuseColor = vec4( rc, a );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rr, .3, 1. );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( normal + mat3( viewMatrix ) * vec3( rn.x * 2. - 1., 0., 1. - rn.y * 2. ) * .8 );\n#include <normal_fragment_maps>')
  }))
}

/** Drape a road ribbon over the terrain. */
export function buildRoad(r, field, tex) {
  const pts = smoothPath(r.pts, 3), C = 6, P = [], A = [], N = [], I = []
  let s = 0
  pts.forEach(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L
    if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1])
    for (let k = 0; k <= C; k++) {
      const t = (k / C * 2 - 1) * r.width / 2, px = x + nx * t, pz = z + nz * t
      P.push(px, field.at(px, pz) + 0.05, pz); N.push(...field.normal(px, pz)); A.push(t, r.width / 2, s, r.marks ? 1 : 0)
      if (i && k) { const o = i * (C + 1) + k; I.push(o, o - 1, o - C - 2, o, o - C - 2, o - C - 1) }
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); g.setAttribute('aR', new BufferAttribute(new Float32Array(A), 4)); g.setIndex(I)
  // wind towards +y whichever way the path runs
  const ax = P[3] - P[0], az = P[5] - P[2], k = (C + 1) * 3, bx = P[k] - P[0], bz = P[k + 2] - P[2]
  if (az * bx - ax * bz < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]
  g.setIndex(I)
  const m = new Mesh(g, roadMaterial(r.type, tex, r.type === 'asphalt' ? 3.5 : 3)); m.receiveShadow = true; m.renderOrder = 0
  m.userData.path = pts
  return m
}
export const onRoad = (roads, x, z, pad = 0) => roads.some(r => nearestOnPath(r.pts, x, z).d < r.width / 2 + pad)
