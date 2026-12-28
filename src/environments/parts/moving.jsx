import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedMesh, Matrix4, Quaternion, Vector3, Euler, IcosahedronGeometry } from 'three'
import { Kit } from '../../kit/Kit.js'
import { useStore } from '../../state/store.js'
import { runtime } from '../../core/runtime.js'
import { damp, mulberry } from '../../core/noise.js'

/** Ore riding the conveyors. Speed eases to zero when the plant is switched off. */
export function BeltLoad({ world }) {
  const s = useMemo(() => {
    const r = mulberry(4), items = []
    for (const b of world.belts) { const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2]); for (let i = 0; i < L * 2.2; i++) items.push({ b, L, t: r(), o: (r() - 0.5) * b.w, s: 0.09 + r() * 0.17, q: new Quaternion().setFromEuler(new Euler(r() * 6, r() * 6, 0)) }) }
    const g = new IcosahedronGeometry(1, 1), m = new InstancedMesh(g, world.lib.coal, items.length); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true
    return { m, items, v: 2.6, mat: new Matrix4(), p: new Vector3(), k: new Vector3() }
  }, [world])
  useEffect(() => () => { s.m.geometry.dispose(); s.m.dispose() }, [s])
  useFrame((_, dt) => {
    s.v = damp(s.v, useStore.getState().power ? 2.6 : 0, 0.8, dt)
    if (runtime.freeze || (s.v < 0.01 && s.done)) return
    s.done = s.v < 0.01
    s.items.forEach((o, i) => {
      o.t = (o.t + s.v * Math.min(dt, 0.1) / o.L) % 1
      const { a, b } = o.b, h = Math.hypot(b[0] - a[0], b[2] - a[2]), x = (b[2] - a[2]) / h, z = -(b[0] - a[0]) / h
      s.p.set(a[0] + (b[0] - a[0]) * o.t + x * o.o, a[1] + (b[1] - a[1]) * o.t + o.s * 0.5, a[2] + (b[2] - a[2]) * o.t + z * o.o)
      s.m.setMatrixAt(i, s.mat.compose(s.p, o.q, s.k.setScalar(o.s)))
    })
    s.m.instanceMatrix.needsUpdate = true
  })
  return <primitive object={s.m} />
}

/** Build a small kit into a group that can be animated as one piece. */
export function useKitPart(world, make) {
  const g = useMemo(() => { const k = new Kit(); make(k); return k.build(world.lib) }, [world]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => g.children.forEach(m => m.dispose()), [g])
  return g
}

/** Loose physics objects drawn at their rigid bodies. */
export function PropMeshes({ world }) {
  const sets = useMemo(() => {
    const make = {
      barrel: (k, s, c) => { k.cyl('paint', 0, -s[1] / 2, 0, s[0] / 2, s[1], { color: c }); for (const y of [-0.17, 0.15, -s[1] / 2, s[1] / 2 - 0.03]) k.cyl('paint', 0, y, 0, s[0] / 2 + 0.012, 0.03, { color: c }) },
      crate: (k, s) => { k.box('wood', 0, -s[1] / 2 + 0.03, 0, s[0] - 0.06, s[1] - 0.06, s[2] - 0.06, { color: 0xe0c49a }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood', x * (s[0] / 2 - 0.05), -s[1] / 2, z * (s[2] / 2 - 0.05), 0.1, s[1], 0.1, { color: 0xc6a87e }); for (const y of [-s[1] / 2, s[1] / 2 - 0.1]) for (const e of [-1, 1]) { k.box('wood', 0, y, e * (s[2] / 2 - 0.02), s[0], 0.1, 0.05, { color: 0xc6a87e }); k.box('wood', e * (s[0] / 2 - 0.02), y, 0, 0.05, 0.1, s[2], { color: 0xc6a87e }) } },
      cone: (k, s) => { k.box('paint', 0, -s[1] / 2, 0, s[0], 0.04, s[0], { color: 0x1c1c1c }); k.cyl('paint', 0, -s[1] / 2 + 0.04, 0, s[0] * 0.36, s[1] * 0.62, { shape: 'cone', color: 0xd8480f }); k.cyl('paint', 0, s[1] * 0.02, 0, s[0] * 0.235, s[1] * 0.16, { shape: 'cyl', color: 0xe8e6e0 }); k.cyl('paint', 0, s[1] * 0.16, 0, s[0] * 0.15, s[1] * 0.34, { shape: 'cone', color: 0xd8480f }) },
      log: (k, s) => { k.pipe('wood', [-s[0] / 2, 0, 0], [s[0] / 2, 0, 0], s[1] / 2, { color: 0x9c8468 }) },
      stone: (k, s) => { k.sphere('concrete', 0, 0, 0, s[0] / 2, { sy: 0.8, color: 0xb0aaa0 }) },
      bin: (k, s) => { k.box('paint', 0, -s[1] / 2, 0, s[0], s[1] * 0.88, s[2], { color: 0x35523f }); k.box('paint', 0, s[1] * 0.38, 0, s[0] + 0.05, s[1] * 0.12, s[2] + 0.05, { color: 0x27392e }) },
    }
    return world.physics.props.map((p, i) => { const k = new Kit(); make[p.kind](k, p.size, [0x2c5a7a, 0x9c3a22, 0xb58a1e, 0x4f6a52][i % 4]); return { p, g: k.build(world.lib) } })
  }, [world])
  useEffect(() => () => sets.forEach(s => s.g.children.forEach(m => m.dispose())), [sets])
  useFrame(() => { for (const { p, g } of sets) { if (p.body.isSleeping() && g.userData.set) continue; const t = p.body.translation(), q = p.body.rotation(); g.position.set(t.x, t.y, t.z); g.quaternion.set(q.x, q.y, q.z, q.w); g.userData.set = true; for (const m of g.children) m.frustumCulled = true } })
  return <>{sets.map((s, i) => <primitive key={i} object={s.g} />)}</>
}

/** Control box that toggles the world's main power. */
export function switchBox(w, x, z, ry, label, done) {
  const y = w.field.at(x, z)
  w.kit.at(x, y, z, ry, k => { k.box('concrete', 0, -0.3, 0, 0.8, 0.45, 0.6); k.box('paint', 0, 0.15, 0, 0.62, 1.25, 0.34, { color: 0x55656a, c: true }); k.box('paint', 0, 0.75, 0.18, 0.36, 0.4, 0.03, { color: 0xb8bdb8 }); k.cyl('paint', 0, 0.94, 0.2, 0.055, 0.06, { rx: 1.5708, color: 0xc01f16 }); k.box('light', 0.2, 1.24, 0.18, 0.06, 0.06, 0.03, { color: [0.2, 3, 0.5] }) })
  w.switches.push({ pos: [x, y + 1, z], label, done })
}
