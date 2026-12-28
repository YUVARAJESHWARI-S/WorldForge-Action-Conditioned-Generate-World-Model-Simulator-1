import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, BufferAttribute, Vector3, Mesh, Group } from 'three'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'

const CHUNK = 64            // cells per chunk side at full detail (128 m)
const STEPS = [1, 2, 4, 8]  // cell stride per LOD
const RANGE = [120, 250, 480]

function chunkGeometry(field, mask, ci, cj, stride) {
  const { n, step, size, data } = field
  const m = CHUNK / stride + 1, count = m * m + 4 * m
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), alt = new Float32Array(count)
  const H = (i, j) => data[Math.min(Math.max(j, 0), n - 1) * n + Math.min(Math.max(i, 0), n - 1)]
  const put = (k, i, j, drop) => {
    const x = i * step - size / 2, z = j * step - size / 2, y = H(i, j)
    const dx = H(i - 1, j) - H(i + 1, j), dz = H(i, j - 1) - H(i, j + 1), l = Math.hypot(dx, 2 * step, dz)
    pos.set([x, y - drop, z], k * 3); nor.set([dx / l, 2 * step / l, dz / l], k * 3)
    alt[k] = mask(x, z, y, 2 * step / l)[0]
  }
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) put(b * m + a, ci * CHUNK + a * stride, cj * CHUNK + b * stride, 0)
  // skirts hide cracks between neighbouring LODs
  const edge = [a => [a, 0], a => [a, m - 1], a => [0, a], a => [m - 1, a]]
  edge.forEach((f, e) => { for (let a = 0; a < m; a++) { const [p, q] = f(a); put(m * m + e * m + a, ci * CHUNK + p * stride, cj * CHUNK + q * stride, stride * 2.5) } })
  const idx = []
  for (let b = 0; b < m - 1; b++) for (let a = 0; a < m - 1; a++) { const k = b * m + a; idx.push(k, k + m, k + 1, k + 1, k + m, k + m + 1) }
  edge.forEach((f, e) => {
    for (let a = 0; a < m - 1; a++) {
      const [p, q] = f(a), [r, s] = f(a + 1), t0 = q * m + p, t1 = s * m + r, s0 = m * m + e * m + a, s1 = s0 + 1
      if (e === 0 || e === 3) idx.push(t0, t1, s0, t1, s1, s0); else idx.push(t0, s0, t1, t1, s0, s1)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aAlt', new BufferAttribute(alt, 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

/** Coarse ring of the same height function out to the horizon. */
function horizonGeometry(field, fn, mask) {
  const A = 160, R = 34, r0 = field.size * 0.5
  const pos = [], nor = [], alt = [], idx = []
  for (let r = 0; r <= R; r++) {
    for (let a = 0; a <= A; a++) {
      const t = (a / A) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t)
      // square inner edge that matches the terrain border, round outer edge
      const sq = r0 / Math.max(Math.abs(c), Math.abs(s)) - 3, k = r / R, d = sq + (3600 - sq) * k * k
      const x = c * d, z = s * d, e = 6 + d * 0.01, y = fn(x, z) - (r === 0 ? 5 : 0)
      const dx = fn(x - e, z) - fn(x + e, z), dz = fn(x, z - e) - fn(x, z + e), l = Math.hypot(dx, 2 * e, dz)
      pos.push(x, y, z); nor.push(dx / l, 2 * e / l, dz / l); alt.push(mask(x, z, y, 2 * e / l)[0])
      if (r < R && a < A) { const i = r * (A + 1) + a; idx.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('aAlt', new BufferAttribute(new Float32Array(alt), 1))
  g.setIndex(idx)
  return g
}

export function buildTerrain(field, mask, heightFn, material) {
  const group = new Group(), chunks = [], per = field.cells / CHUNK
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
    const lods = STEPS.map(s => chunkGeometry(field, mask, i, j, s))
    const mesh = new Mesh(lods[3], material)
    mesh.receiveShadow = true; mesh.castShadow = true
    mesh.matrixAutoUpdate = false
    group.add(mesh)
    chunks.push({ mesh, lods, sphere: lods[0].boundingSphere.clone(), half: CHUNK * field.step / 2 })
  }
  const far = new Mesh(horizonGeometry(field, heightFn, mask), material)
  far.matrixAutoUpdate = false
  group.add(far)
  return { group, chunks }
}

export function Terrain({ terrain }) {
  const mul = QUALITY[useStore(s => s.settings.quality)].lod
  const last = useRef(new Vector3(1e9, 0, 0))
  useEffect(() => { last.current.x = 1e9 }, [mul, terrain])
  useFrame(({ camera }) => {
    if (camera.position.distanceToSquared(last.current) < 16) return
    last.current.copy(camera.position)
    for (const c of terrain.chunks) {
      const d = Math.max(Math.abs(camera.position.x - c.sphere.center.x), Math.abs(camera.position.z - c.sphere.center.z)) - c.half
      let l = 0
      while (l < 3 && d > RANGE[l] * mul) l++
      if (c.mesh.geometry !== c.lods[l]) c.mesh.geometry = c.lods[l]
    }
  })
  useEffect(() => () => { terrain.chunks.forEach(c => c.lods.forEach(g => g.dispose())); terrain.group.traverse(o => o.geometry?.dispose()) }, [terrain])
  return <primitive object={terrain.group} />
}
