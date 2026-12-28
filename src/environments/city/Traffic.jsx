import { useMemo, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedMesh, Matrix4, Quaternion, Vector3, Color, SphereGeometry, MeshBasicMaterial } from 'three'
import { carGeometry } from '../../vehicles/carGeometry.js'
import { carMaterials } from '../../vehicles/materials.js'
import { mulberry, clamp } from '../../core/noise.js'
import { runtime } from '../../core/runtime.js'
import { P, ROAD_W, LINES, signal } from './grid.js'

const PAINT = [0xdadcdc, 0x15171a, 0x8e9396, 0x5f1512, 0x1d3a5c, 0x2b2f31, 0xb9bcbd, 0x4b5a4a, 0xc8a02a, 0xe6e6e2]
const HALF = P * 5.4

/** Cars and buses that keep distance, stop at red lights and brake for you. */
export function Traffic({ world }) {
  const s = useMemo(() => {
    const r = mulberry(9), types = ['sedan', 'suv', 'bus', 'sedan', 'suv'], cars = []
    for (const L of LINES.filter(l => Math.abs(l) < P * 2.6)) for (const axis of [0, 1]) for (const dir of [-1, 1]) for (const lane of [0.27, 0.74]) {
      const n = lane < 0.5 ? 3 : 2
      for (let i = 0; i < n; i++) {
        const type = lane > 0.5 && r() < 0.35 ? 'bus' : types[(r() * 2) | 0], v = type === 'bus' ? 9 : 10.5 + r() * 4
        // left-hand traffic: driving towards -z keeps to -x
        const side = axis === 0 ? dir : -dir
        cars.push({ type, axis, dir, line: L, off: side * lane * ROAD_W / 2, key: `${axis}|${L}|${dir}|${lane}`, s: -HALF + (i + r() * 0.7) * (2 * HALF / n), v, max: v, len: carGeometry(type).dim.l, color: PAINT[(r() * PAINT.length) | 0], roll: 0 })
      }
    }
    const M = carMaterials(), parts = [], byType = {}
    for (const type of ['sedan', 'suv', 'bus']) {
      const list = cars.filter(c => c.type === type), g = carGeometry(type); byType[type] = list
      const add = (geo, mat, n, shadow) => { const m = new InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; parts.push(m); return m }
      const paint = add(g.paint, M.paint, list.length, true); list.forEach((c, i) => paint.setColorAt(i, new Color(type === 'bus' ? [0xb3271e, 0x2a6a4a, 0xc9c6ba][i % 3] : c.color)))
      list.body = [paint, add(g.glass, M.glass, list.length, false), add(g.trim, M.trim, list.length, false), add(g.head, M.head, list.length, false), add(g.tail, M.tail, list.length, false)]
      list.wheel = [add(g.wheel.tyre, M.tyre, list.length * 4, true), add(g.wheel.rim, M.rim, list.length * 4, false)]; list.dim = g.dim
    }
    const lanes = new Map(); cars.forEach(c => (lanes.get(c.key) ?? lanes.set(c.key, []).get(c.key)).push(c))
    cars.forEach(c => { const d = carGeometry(c.type).dim; c.body = world.physics.addKinematic([d.w, d.roof * 1.05, d.l * 0.97]); c.h = d.roof })
    const lamp = new InstancedMesh(new SphereGeometry(0.115, 12, 8), new MeshBasicMaterial({ toneMapped: false }), world.signals.length); world.signals.forEach((q, i) => { lamp.setMatrixAt(i, new Matrix4().makeTranslation(...q.p)); lamp.setColorAt(i, new Color(0, 0, 0)) }); lamp.computeBoundingSphere(); parts.push(lamp)
    return { cars, byType, parts, lanes, lamp, m: new Matrix4(), q: new Quaternion(), w: new Quaternion(), p: new Vector3(), one: new Vector3(1, 1, 1), up: new Vector3(0, 1, 0), v: new Vector3(), key: '' }
  }, [world])
  useEffect(() => () => { s.parts.forEach(p => p.dispose()); s.lamp.geometry.dispose(); s.lamp.material.dispose() }, [s])
  const time = useRef(3)

  useFrame((_, raw) => {
    if (runtime.freeze && s.done) return
    s.done = true
    const dt = Math.min(raw, 0.1); time.current += dt
    const sig = [signal(0, time.current), signal(1, time.current)], key = sig.join()
    if (key !== s.key) { s.key = key; const on = [[6, 0.25, 0.12], [5, 2.6, 0.2], [0.3, 4.5, 1.6]], c = new Color(); world.signals.forEach((q, i) => { const lit = sig[q.axis] === q.c; s.lamp.setColorAt(i, lit ? c.setRGB(...on[q.c]) : c.setRGB(on[q.c][0] * 0.012, on[q.c][1] * 0.012, on[q.c][2] * 0.012)) }); s.lamp.instanceColor.needsUpdate = true }
    const tr = world.physics.truck.body.translation()
    for (const lane of s.lanes.values()) {
      for (const c of lane) {
        let gap = 1e3
        for (const o of lane) if (o !== c) { let d = (o.s - c.s) * c.dir; if (d < 0) d += 2 * HALF; gap = Math.min(gap, d - (o.len + c.len) / 2 - 2.4) }
        // stop line of the next junction
        for (const j of LINES) { const d = (j - c.s) * c.dir - ROAD_W / 2 - 5.4 - c.len / 2; if (d > -1.5 && d < 60 && sig[c.axis] < 2 && !(sig[c.axis] === 1 && d < c.v * 1.1)) gap = Math.min(gap, Math.max(0, d)) }
        for (const p of [runtime.driving ? null : runtime.pos, tr]) { if (!p) continue; const [a, b] = c.axis === 0 ? [p.z, p.x] : [p.x, p.z], d = (a - c.s) * c.dir; if (d > 0 && d < 40 && Math.abs(b - c.line - c.off) < 2.1 && p.y < 4) gap = Math.min(gap, Math.max(0, d - c.len / 2 - 3.2)) }
        const want = Math.min(c.max, Math.sqrt(Math.max(0, 2 * 4.2 * gap)))
        c.v = clamp(want, Math.max(0, c.v - 7.5 * dt), c.v + 2.4 * dt); if (gap <= 0.05) c.v = 0
        c.s += c.v * c.dir * dt; if (c.s * c.dir > HALF) c.s -= 2 * HALF * c.dir
        c.roll += c.v * dt
      }
    }
    for (const type of Object.keys(s.byType)) {
      const list = s.byType[type], d = list.dim
      list.forEach((c, i) => {
        const x = c.axis === 0 ? c.line + c.off : c.s, z = c.axis === 0 ? c.s : c.line + c.off, yaw = c.axis === 0 ? (c.dir < 0 ? 0 : Math.PI) : (c.dir < 0 ? Math.PI / 2 : -Math.PI / 2)
        s.q.setFromAxisAngle(s.up, yaw); s.m.compose(s.p.set(x, 0.0, z), s.q, s.one); for (const b of list.body) b.setMatrixAt(i, s.m)
        for (let w = 0; w < 4; w++) { s.v.set((w & 1 ? 1 : -1) * d.track / 2, d.r, w < 2 ? -d.front : d.rear).applyQuaternion(s.q); s.w.copy(s.q).multiply(new Quaternion(Math.sin(-c.roll / d.r / 2), 0, 0, Math.cos(-c.roll / d.r / 2))); s.m.compose(s.p.set(x + s.v.x, d.r, z + s.v.z), s.w, s.one); for (const b of list.wheel) b.setMatrixAt(i * 4 + w, s.m) }
        c.body.move(x, d.roof * 0.55, z, yaw)
      })
      for (const b of [...list.body, ...list.wheel]) b.instanceMatrix.needsUpdate = true
    }
  })
  return <>{s.parts.map((p, i) => <primitive key={i} object={p} />)}</>
}
