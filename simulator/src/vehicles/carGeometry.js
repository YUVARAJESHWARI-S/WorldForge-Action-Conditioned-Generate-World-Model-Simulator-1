import { Shape, Path, ExtrudeGeometry, BoxGeometry, LatheGeometry, CylinderGeometry, Vector2 } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { smoothstep } from '../core/noise.js'

/**
 * Vehicles are lofted from a side silhouette: the outline (with wheel arches) is extruded across
 * the width with a rounded bevel, then pinched towards the nose, tail and roof. Front is -z.
 */
const TYPES = {
  sedan: { w: 1.82, front: 1.38, rear: 1.36, r: 0.33, belt: 0.93, roof: 1.44, track: 1.56,
    body: [[-2.3, 0.42], [-2.33, 0.6], [-2.2, 0.74], [-1.55, 0.86], [-0.95, 0.94], [0.6, 0.97], [1.55, 0.98], [2.2, 0.95], [2.32, 0.8], [2.3, 0.45]],
    cab: [[-1.05, 0.9], [-0.3, 1.4], [0.1, 1.45], [0.75, 1.42], [1.72, 0.93]], pillars: [-0.18, 0.62] },
  suv: { w: 1.92, front: 1.42, rear: 1.42, r: 0.38, belt: 1.08, roof: 1.76, track: 1.64,
    body: [[-2.28, 0.48], [-2.34, 0.75], [-2.24, 0.95], [-1.5, 1.05], [-1.0, 1.1], [0.8, 1.12], [2.2, 1.12], [2.32, 0.98], [2.32, 0.5]],
    cab: [[-1.12, 1.05], [-0.42, 1.68], [0.0, 1.75], [1.7, 1.72], [2.2, 1.08]], pillars: [-0.22, 0.72, 1.55] },
  pickup: { w: 1.96, front: 1.62, rear: 1.62, r: 0.41, belt: 1.16, roof: 1.84, track: 1.68, bed: [0.72, 2.6],
    body: [[-2.62, 0.55], [-2.7, 0.8], [-2.62, 1.05], [-1.7, 1.14], [-1.15, 1.18], [0.6, 1.2], [2.66, 1.18], [2.72, 1.1], [2.7, 0.6]],
    cab: [[-1.25, 1.12], [-0.6, 1.76], [-0.2, 1.84], [0.35, 1.82], [0.66, 1.14]], pillars: [-0.12] },
  bus: { w: 2.5, front: 3.6, rear: 3.2, r: 0.5, belt: 1.25, roof: 3.1, track: 2.15,
    body: [[-5.6, 0.45], [-5.66, 0.9], [-5.62, 1.3], [5.6, 1.3], [5.66, 1.0], [5.6, 0.45]],
    cab: [[-5.62, 1.25], [-5.4, 2.9], [-5.1, 3.12], [5.2, 3.12], [5.55, 2.95], [5.6, 1.25]], pillars: [-4.4, -2.8, -1.2, 0.4, 2, 3.6] },
}

const shapeOf = pts => { const s = new Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s }

function extrude(shape, width, bevel, seg = 3) {
  const g = new ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, bevelOffset: -bevel, curveSegments: 12, steps: 1 })
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2)      // shape x -> z, extrusion -> x
  return g
}
function deform(g, f) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * f(p.getY(i), p.getZ(i)))
  return g
}
const clean = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n }
const box = (x, y, z, sx, sy, sz) => clean(new BoxGeometry(sx, sy, sz).translate(x, y, z))
const cache = {}

export function carGeometry(type) {
  if (cache[type]) return cache[type]
  const t = TYPES[type], L = t.body.at(-1)[0], half = t.w / 2
  // body outline, with wheel arches cut along the sill
  const s = new Shape(), y0 = t.body[0][1] - 0.2, R = t.r + 0.07
  t.body.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  const dy = t.r - y0, cut = Math.sqrt(Math.max(0, R * R - dy * dy)), a = Math.asin(dy / R)
  s.lineTo(L - 0.12, y0)
  for (const zc of [t.rear, -t.front]) { s.lineTo(zc + cut, y0); s.absarc(zc, t.r, R, -a, Math.PI + a, false) }
  s.lineTo(t.body[0][0] + 0.12, y0); s.closePath()
  const plan = (y, z) => 1 - 0.11 * smoothstep(0.55, 1, Math.abs(z) / Math.abs(L)) ** 1.6 * (type === 'bus' ? 0.4 : 1)
  const body = deform(extrude(s, t.w, 0.09), plan)
  const roofPinch = (y, z) => plan(y, z) * (1 - (type === 'bus' ? 0.05 : 0.2) * smoothstep(t.belt - 0.05, t.roof, y))

  // glasshouse: a painted frame with window openings around a dark glass core
  const cab = t.cab, inset = cab.map(([x, y], i) => [x + (i < cab.length / 2 ? 0.05 : -0.05), y])
  const frame = shapeOf(inset), hi = t.roof - 0.1, lo = t.belt + 0.05
  const front = y => { const [a0, a1] = cab; return a0[0] + (a1[0] - a0[0]) * (y - a0[1]) / (a1[1] - a0[1]) }
  const back = y => { const b0 = cab.at(-1), b1 = cab.at(-2); return b0[0] + (b1[0] - b0[0]) * (y - b0[1]) / (b1[1] - b0[1]) }
  const cuts = [null, ...t.pillars, null]
  for (let i = 0; i < cuts.length - 1; i++) {
    const p = cuts[i], q = cuts[i + 1], f = y => (p === null ? front(y) + 0.16 : p + 0.05), b = y => (q === null ? back(y) - 0.16 : q - 0.05)
    if (b(hi) - f(hi) < 0.08 && b(lo) - f(lo) < 0.2) continue
    const h = new Path(); h.moveTo(f(lo), lo); h.lineTo(b(lo), lo); h.lineTo(Math.max(b(hi), f(hi) + 0.03), hi); h.lineTo(f(hi), hi); h.closePath(); frame.holes.push(h)
  }
  const cabW = t.w - 0.1
  const shell = deform(extrude(frame, cabW, 0.03, 2), roofPinch)
  const glass = deform(extrude(shapeOf(cab.map(([x, y], i) => [x, y - (i > 0 && i < cab.length - 1 ? 0.035 : 0)])), cabW - 0.05, 0.02, 1), roofPinch)
  const paint = [clean(body), clean(shell)]
  for (const sx of [-1, 1]) paint.push(box(sx * (half + 0.09), t.belt + 0.1, cab[0][0] + 0.42, 0.2, 0.14, 0.1))    // mirrors

  // dark trim: grille, bumpers, sills, underbody, handles, bed liner
  const f = t.body[0][0], fw = t.w * 0.86
  const trim = [
    box(0, t.belt - 0.33, f - 0.0, fw * 0.62, 0.17, 0.09), box(0, y0 + 0.12, f + 0.05, fw * 0.95, 0.2, 0.12), box(0, y0 + 0.12, L - 0.05, fw * 0.95, 0.22, 0.12),
    box(0, y0 + 0.06, 0, t.w - 0.24, 0.16, (t.front + t.rear) - R * 2), box(0, t.r + 0.1, 0, t.w * 0.72, 0.3, L * 1.8),
    ...[-1, 1].flatMap(sx => t.pillars.slice(0, 2).map(p => box(sx * (half + 0.004), t.belt - 0.1, p + 0.32, 0.03, 0.035, 0.17))),
  ]
  if (t.bed) trim.push(box(0, t.belt + 0.045, (t.bed[0] + t.bed[1]) / 2 + 0.02, t.w - 0.34, 0.03, t.bed[1] - t.bed[0] - 0.12))
  const hy = t.belt - 0.24
  const head = [-1, 1].map(sx => box(sx * fw * 0.4, hy, f + 0.035, fw * 0.16, 0.12, 0.14))
  const tail = [-1, 1].map(sx => box(sx * fw * 0.41, hy + 0.05, L - 0.025, fw * 0.13, 0.2, 0.1))
  const crease = (list, k = 0.5) => toCreasedNormals(mergeGeometries(list), k)
  return (cache[type] = { paint: crease(paint), glass: crease([clean(glass)]), trim: crease(trim), head: crease(head), tail: crease(tail), wheel: wheelGeometry(t.r, type === 'pickup' ? 0.27 : 0.22), dim: { ...t, l: L * 2 } })
}

function wheelGeometry(r, w) {
  const h = w / 2, P = [[r * 0.64, -h * 0.9], [r * 0.93, -h], [r * 0.985, -h * 0.82], [r, -h * 0.5], [r, h * 0.5], [r * 0.985, h * 0.82], [r * 0.93, h], [r * 0.64, h * 0.9]].map(([a, b]) => new Vector2(a, b))
  const tyre = new LatheGeometry(P, 36).rotateZ(Math.PI / 2)
  const parts = [clean(new CylinderGeometry(r * 0.66, r * 0.66, w * 0.55, 30, 1, true).rotateZ(Math.PI / 2)), clean(new CylinderGeometry(r * 0.17, r * 0.17, w * 0.92, 14).rotateZ(Math.PI / 2)), clean(new CylinderGeometry(r * 0.42, r * 0.42, w * 0.3, 20).rotateZ(Math.PI / 2))]
  for (let i = 0; i < 10; i++) parts.push(clean(new BoxGeometry(w * 0.72, r * 0.52, r * 0.1).translate(0, r * 0.38, 0).rotateX(i * Math.PI / 5)))
  parts.push(clean(new LatheGeometry([[r * 0.6, h * 0.86], [r * 0.67, h * 0.92], [r * 0.67, h * 0.7]].map(([a, b]) => new Vector2(a, b)), 30).rotateZ(-Math.PI / 2)), clean(new LatheGeometry([[r * 0.6, h * 0.86], [r * 0.67, h * 0.92], [r * 0.67, h * 0.7]].map(([a, b]) => new Vector2(a, b)), 30).rotateZ(Math.PI / 2)))
  return { tyre: toCreasedNormals(clean(tyre), 0.6), rim: toCreasedNormals(mergeGeometries(parts), 0.5) }
}
