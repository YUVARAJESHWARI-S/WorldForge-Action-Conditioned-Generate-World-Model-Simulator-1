import { IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Euler, Vector3, Group } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Noise } from '../core/noise.js'

let shapes
/** Boulders: subdivided spheres cut by random planes (fracture faces) then roughened with noise. */
function rockShapes() {
  if (shapes) return shapes
  shapes = [11, 23, 37, 58, 71].map((seed, k) => [16, 4].map(detail => {
    const g0 = new IcosahedronGeometry(1, detail); g0.deleteAttribute('uv'); g0.deleteAttribute('normal')
    const g = mergeVertices(g0, 1e-4), n = new Noise(seed), p = g.attributes.position, v = new Vector3()
    const planes = Array.from({ length: 11 }, (_, i) => { const a = i * 2.399 + seed, y = 1 - 2 * (i + 0.5) / 11, r = Math.sqrt(1 - y * y); return [new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.62 + 0.3 * Math.abs(n.get(i * 3.3, seed))] })
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const u = v.clone()
      for (const [d, h] of planes) { const e = v.dot(d) - h; if (e > 0) v.addScaledVector(d, -e * 0.92) }
      const f = n.fbm(u.x * 1.7 + u.y * 2.1 + seed, u.z * 1.7 - u.y * 1.3, 5) * 0.2 + n.ridged(u.x * 2.6 + u.y, u.z * 2.6 + u.y * 1.7, 3) * 0.06
      v.multiplyScalar(1 + f); p.setXYZ(i, v.x, v.y * [0.75, 0.62, 0.9, 0.7, 0.55][k], v.z)
    }
    g.computeVertexNormals(); return g
  }))
  return shapes
}

/** items: {x,y,z,s,[sy]} ; returns a group with near and far meshes per cell, and colliders for large rocks. */
export function buildRocks(items, material, rnd, colliders) {
  const S = rockShapes(), cells = new Map(), group = new Group()
  for (const r of items) {
    const k = (rnd() * S.length) | 0, key = `${k}|${Math.floor(r.x / 128)}|${Math.floor(r.z / 128)}|${r.s > 1.2 ? 1 : 0}`
    const q = new Quaternion().setFromEuler(new Euler((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5)), sy = r.sy ?? 1
    const m = new Matrix4().compose(new Vector3(r.x, r.y + r.s * 0.18 * sy, r.z), q, new Vector3(r.s * (0.8 + rnd() * 0.5), r.s * sy, r.s * (0.8 + rnd() * 0.5)))
    if (r.s > 0.55) colliders.push({ type: 'cyl', p: [r.x, r.y + r.s * 0.2 * sy, r.z], r: r.s * 0.82, h: r.s * sy * 1.05 });
    (cells.get(key) ?? cells.set(key, { k, big: r.s > 1.2, list: [] }).get(key)).list.push(m)
  }
  for (const { k, big, list } of cells.values()) {
    const mesh = new InstancedMesh(S[k][1], material, list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false
    mesh.userData.lods = S[k]; mesh.userData.big = big
    group.add(mesh)
  }
  return group
}

export function updateRocks(group, cam, detail) {
  for (const m of group.children) {
    const d = m.boundingSphere.distanceToPoint(cam), u = m.userData
    m.visible = u.big || d < detail * 1.6
    const g = u.lods[d < detail * 0.35 ? 0 : 1]
    if (m.geometry !== g) m.geometry = g
  }
}
