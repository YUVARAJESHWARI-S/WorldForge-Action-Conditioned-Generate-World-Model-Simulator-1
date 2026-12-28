import { useMemo, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedMesh, Matrix4, Quaternion, Vector3, Group, DynamicDrawUsage, Color } from 'three'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'

const CELL = 96
/**
 * Trees at two levels of detail. Full geometry is instanced near the viewer; everything else is
 * an impostor, grouped in cells so off-screen forest is culled. Lists refresh as you move.
 */
export function Forest({ world }) {
  const q = QUALITY[useStore(s => s.settings.quality)]
  const last = useRef(new Vector3(1e9, 0, 0))
  const f = useMemo(() => {
    const group = new Group(), sets = []
    for (const { tree, items } of world.trees) {
      if (!items.length) continue
      const mats = items.map(t => new Matrix4().compose(new Vector3(t.x, t.y - 0.12 * t.s, t.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.r), new Vector3(t.s * t.w, t.s, t.s * t.w)))
      const cap = Math.min(items.length, 260)
      const near = [[tree.bark, tree.barkMat], [tree.leaf, tree.leafMat]].map(([g, m]) => { const i = new InstancedMesh(g, m, cap); i.instanceMatrix.setUsage(DynamicDrawUsage); i.castShadow = i.receiveShadow = true; i.count = 0; i.frustumCulled = false; group.add(i); return i })
      const cells = new Map()
      items.forEach((t, i) => { const k = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(i) })
      const far = [...cells.values()].map(ids => {
        const m = new InstancedMesh(tree.impostor.geo, tree.impostor.mat, ids.length), c = new Color()
        ids.forEach((id, k) => { m.setMatrixAt(k, mats[id]); const v = 0.8 + 0.35 * items[id].c; m.setColorAt(k, c.setRGB(v * (0.94 + items[id].c * 0.16), v, v * 0.95)) })
        m.computeBoundingSphere(); m.castShadow = false; group.add(m)
        return { m, ids, sphere: m.boundingSphere.clone() }
      })
      sets.push({ items, mats, near, far, cap, hide: tree.height < 3 ? 2.2 : 0 })
    }
    return { group, sets }
  }, [world])
  useEffect(() => { last.current.x = 1e9 }, [f, q])
  useEffect(() => () => f.group.children.forEach(m => m.dispose()), [f])

  useFrame(({ camera }) => {
    const p = camera.position
    if (p.distanceToSquared(last.current) < 9) return
    last.current.copy(p)
    const zero = new Matrix4().makeScale(0, 0, 0), r = q.treeNear
    for (const s of f.sets) {
      const list = []
      for (const c of s.far) {
        const d = c.sphere.distanceToPoint(p)
        if (s.hide) c.m.visible = d < r * s.hide * 2
        if (d > r && !c.dirty) continue
        c.dirty = false
        c.ids.forEach((id, k) => {
          const t = s.items[id], D = Math.hypot(t.x - p.x, t.z - p.z)
          const close = D < r && list.length < s.cap * 3
          if (close) { list.push([D, id]); c.dirty = true }
          c.m.setMatrixAt(k, close ? zero : s.mats[id])
        })
        c.m.instanceMatrix.needsUpdate = true
      }
      list.sort((a, b) => a[0] - b[0])
      const n = Math.min(s.cap, list.length)
      for (const m of s.near) { for (let i = 0; i < n; i++) m.setMatrixAt(i, s.mats[list[i][1]]); m.count = n; m.instanceMatrix.needsUpdate = true }
    }
  })
  return <primitive object={f.group} />
}
