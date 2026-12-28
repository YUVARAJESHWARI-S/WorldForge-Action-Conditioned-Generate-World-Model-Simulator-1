import { BoxGeometry, CylinderGeometry, SphereGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, Color, Group, BufferAttribute } from 'three'

const CELL = 128
const V = (a, b, c) => new Vector3(a, b, c)
const flag = (g, round) => { g.setAttribute('aRound', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(round), 1)); return g }

// Unit shapes: box 1x1x1, cylinder radius 1 height 1, frustum (top 40%), sphere radius 1.
let shapes
export const getShapes = () => (shapes ??= {
  box: flag(new BoxGeometry(1, 1, 1), 0),
  cyl: flag(new CylinderGeometry(1, 1, 1, 28, 1), 1),
  tube: flag(new CylinderGeometry(1, 1, 1, 10, 1), 1),
  cone: flag(new CylinderGeometry(0.4, 1, 1, 28, 1), 1),
  sphere: flag(new SphereGeometry(1, 28, 18), 1),
})

const _c = new Color()

/**
 * Construction kit. Worlds are assembled from thousands of beams, panels and pipes which are
 * batched into InstancedMeshes per material and 128 m cell, so each batch can be culled alone.
 *   d: 1 marks fine detail that is dropped beyond the preset's detail distance
 *   c: true adds a matching physics collider
 */
export class Kit {
  constructor() {
    this.items = new Map(); this.colliders = []; this.count = 0
    this.stack = [new Matrix4()]
  }

  /** Run fn with a local frame, so sub-assemblies can be placed and rotated. */
  at(x, y, z, ry, fn, rx = 0, rz = 0) {
    const m = new Matrix4().compose(V(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1))
    this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop()
  }

  world(x, y, z) { return V(x, y, z).applyMatrix4(this.stack.at(-1)) }

  put(shape, mat, pos, quat, scale, o = {}) {
    const m = this.stack.at(-1).clone().multiply(new Matrix4().compose(pos, quat, scale))
    const e = m.elements, key = [shape, mat, o.d ? 1 : 0, Math.floor(e[12] / CELL), Math.floor(e[14] / CELL)].join('|')
    let list = this.items.get(key)
    if (!list) this.items.set(key, list = { shape, mat, d: !!o.d, m: [], c: [] })
    list.m.push(m); list.c.push(o.color ?? 0xffffff); this.count++
    if (o.c) {
      const p = V(), q = new Quaternion(), s = V(); m.decompose(p, q, s)
      this.colliders.push(shape === 'box' ? { type: 'box', p: p.toArray(), q: q.toArray(), s: s.toArray() } : { type: 'cyl', p: p.toArray(), q: q.toArray(), r: s.x, h: s.y })
    }
  }

  /** Box standing on (x, y, z). */
  box(mat, x, y, z, sx, sy, sz, o = {}) {
    this.put('box', mat, V(x, y + sy / 2, z), new Quaternion().setFromEuler(new Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), V(sx, sy, sz), o)
  }

  /** Upright cylinder standing on (x, y, z). */
  cyl(mat, x, y, z, r, h, o = {}) {
    this.put(o.shape || 'cyl', mat, V(x, y + h / 2, z), new Quaternion().setFromEuler(new Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), V(r, h, r), o)
  }

  sphere(mat, x, y, z, r, o = {}) { this.put('sphere', mat, V(x, y, z), new Quaternion(), V(r, r * (o.sy ?? 1), r), o) }

  _span(shape, mat, a, b, w, h, o) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length()
    if (L < 1e-4) return
    d.divideScalar(L)
    let q
    if (shape === 'box') {                       // length along local z, height stays upright
      const up = Math.abs(d.y) > 0.99 ? V(1, 0, 0) : V(0, 1, 0)
      const x = up.clone().cross(d).normalize(), y = d.clone().cross(x)
      q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, d))
      this.put(shape, mat, A.add(B).multiplyScalar(0.5), q, V(w, h, L), o)
    } else {
      q = new Quaternion().setFromUnitVectors(V(0, 1, 0), d)
      this.put(shape, mat, A.add(B).multiplyScalar(0.5), q, V(w, L, w), o)
    }
  }

  beam(mat, a, b, w, h = w, o = {}) { this._span('box', mat, a, b, w, h, o) }
  pipe(mat, a, b, r, o = {}) { this._span(r > 0.35 ? 'cyl' : 'tube', mat, a, b, r, r, o) }

  /** Invisible collider. */
  solid(x, y, z, sx, sy, sz, ry = 0) {
    const p = this.world(x, y + sy / 2, z), q = new Quaternion().setFromRotationMatrix(this.stack.at(-1)).multiply(new Quaternion().setFromEuler(new Euler(0, ry, 0)))
    this.colliders.push({ type: 'box', p: p.toArray(), q: q.toArray(), s: [sx, sy, sz] })
  }

  // ---- assemblies -------------------------------------------------------------------------

  /** Handrail along a polyline of [x, y, z] floor points. */
  rail(pts, o = {}) {
    const col = o.color ?? 0xd8a526
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.6))
      for (const h of [0.55, 1.1]) this.pipe('paint', [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.024, { color: col, d: 1 })
      for (let k = 0; k <= n; k++) { const t = k / n, p = a.map((v, j) => v + (b[j] - v) * t); this.pipe('paint', p, [p[0], p[1] + 1.1, p[2]], 0.024, { color: col, d: 1 }) }
    }
  }

  /** Four-legged lattice tower or mast between y0 and y1. */
  lattice(mat, x, z, y0, y1, w, o = {}) {
    const h = w / 2, n = Math.max(1, Math.round((y1 - y0) / (o.bay ?? w))), t = o.t ?? 0.12, top = (o.taper ?? 1) * h
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    const at = (i, k) => { const f = k / n, r = h + (top - h) * f; return [x + C[i & 3][0] * r, y0 + (y1 - y0) * f, z + C[i & 3][1] * r] }
    for (let i = 0; i < 4; i++) {
      this.beam(mat, at(i, 0), at(i, n), t * 1.5, t * 1.5, o)
      for (let k = 0; k < n; k++) {
        this.beam(mat, at(i, k), at(i + 1, k + 1), t * 0.7, t * 0.7, { ...o, d: o.d ?? 1 })
        this.beam(mat, at(i + 1, k), at(i, k + 1), t * 0.7, t * 0.7, { ...o, d: o.d ?? 1 })
        this.beam(mat, at(i, k + 1), at(i + 1, k + 1), t, t, o)
      }
    }
    if (o.solid !== false) this.solid(x, y0, z, w, Math.min(6, y1 - y0), w)
  }

  /** Warren truss between two points; w = width, h = height. */
  truss(mat, a, b, w, h, o = {}) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(); d.normalize()
    const s = V(0, 1, 0).cross(d).normalize().multiplyScalar(w / 2), n = Math.max(2, Math.round(L / (o.bay ?? h * 1.3)))
    const at = (t, side, up) => A.clone().addScaledVector(d, L * t).addScaledVector(s, side).add(V(0, up * h, 0)).toArray()
    for (const side of [-1, 1]) {
      for (const up of [0, 1]) this.beam(mat, at(0, side, up), at(1, side, up), 0.16, 0.16, o)
      for (let k = 0; k < n; k++) this.beam(mat, at(k / n, side, k % 2), at((k + 1) / n, side, (k + 1) % 2), 0.09, 0.09, { ...o, d: 1 })
      for (let k = 0; k <= n; k++) this.beam(mat, at(k / n, side, 0), at(k / n, side, 1), 0.08, 0.08, { ...o, d: 1 })
    }
    for (let k = 0; k <= n; k++) this.beam(mat, at(k / n, -1, 0), at(k / n, 1, 0), 0.1, 0.1, { ...o, d: 1 })
  }

  /** Stairs with a side rail, climbing along +z. */
  stairs(x, y, z, w, rise, run, ry = 0) {
    this.at(x, y, z, ry, k => {
      const n = Math.max(2, Math.round(rise / 0.2))
      for (let i = 0; i < n; i++) k.box('steel', 0, (i + 1) * rise / n - 0.05, (i + 0.5) * run / n, w, 0.05, run / n + 0.03, { d: 1, color: 0x9a9c9c })
      for (const s of [-1, 1]) k.beam('paint', [s * w / 2, 0, 0], [s * w / 2, rise, run], 0.06, 0.26, { color: 0x4a5258 })
      k.rail([[-w / 2, 0, 0], [-w / 2, rise, run]]); k.rail([[w / 2, 0, 0], [w / 2, rise, run]])
      const L = Math.hypot(rise, run), a = Math.atan2(rise, run)
      const p = k.world(0, rise / 2 - 0.1, run / 2), q = new Quaternion().setFromRotationMatrix(k.stack.at(-1)).multiply(new Quaternion().setFromEuler(new Euler(-a, 0, 0)))
      k.colliders.push({ type: 'box', p: p.toArray(), q: q.toArray(), s: [w, 0.2, L] })
    })
  }

  /** Chain-link fence along [x, z] points on the ground. */
  fence(pts, ground, h = 2.4) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 3))
      for (let k = 0; k < n; k++) {
        const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n
        const y0 = ground(x0, z0), y1 = ground(x1, z1)
        this.pipe('steel', [x0, y0, z0], [x0, y0 + h + 0.1, z0], 0.035, { d: 1 })
        this.pipe('steel', [x0, y0 + h, z0], [x1, y1 + h, z1], 0.022, { d: 1 })
        this.beam('mesh', [x0, y0 + h / 2, z0], [x1, y1 + h / 2, z1], 0.012, h, { d: 1 })
      }
      this.solid((a[0] + b[0]) / 2, ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) - 1, (a[1] + b[1]) / 2, 0.15, h + 1, L, Math.atan2(b[0] - a[0], b[1] - a[1]))
    }
  }

  /** Turn the collected parts into instanced meshes. */
  build(lib) {
    const g = new Group(), S = getShapes()
    for (const { shape, mat, d, m, c } of this.items.values()) {
      const mesh = new InstancedMesh(S[shape], lib[mat], m.length)
      m.forEach((x, i) => mesh.setMatrixAt(i, x))
      if (mat !== 'glass' && mat !== 'mesh') c.forEach((x, i) => mesh.setColorAt(i, Array.isArray(x) ? _c.setRGB(...x) : _c.set(x)))
      mesh.computeBoundingSphere()
      mesh.castShadow = mat !== 'light' && mat !== 'mark' && mat !== 'mesh'
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.userData.detail = d
      g.add(mesh)
    }
    this.items.clear()
    return g
  }
}

/** Hide fine-detail batches beyond the preset's distance. */
export function updateDetail(group, cam, dist) {
  for (const o of group.children) if (o.userData.detail) o.visible = o.boundingSphere.distanceToPoint(cam) < dist
}
