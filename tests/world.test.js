import test from 'node:test'
import assert from 'node:assert/strict'
import { Noise, mulberry, nearestOnPath, smoothPath } from '../src/core/noise.js'
import { HeightField } from '../src/terrain/HeightField.js'
import { PhysicsWorld, initPhysics } from '../src/physics/PhysicsWorld.js'
import { signal } from '../src/environments/city/grid.js'
import { encodeAction, ACTION_DIM, ACTION_LAYOUT } from '../src/ai/actionVector.js'

test('noise is deterministic and bounded', () => {
  const a = new Noise(5), b = new Noise(5), r = mulberry(1)
  for (let i = 0; i < 4000; i++) {
    const x = r() * 400 - 200, y = r() * 400 - 200, v = a.ridged(x, y)
    assert.equal(v, b.ridged(x, y)); assert.ok(v >= 0 && v <= 1); assert.ok(Math.abs(a.fbm(x, y)) < 1.6)
  }
})

test('height field reproduces its function at grid points', () => {
  const f = new HeightField((x, z) => x * 0.1 + z * 0.2, 64, 32); for (const _ of f.fill());
  assert.ok(Math.abs(f.at(3.3, -7.1) - (0.33 - 1.42)) < 1e-4)
})

test('physics ground matches the rendered ground', async () => {
  await initPhysics()
  const n = new Noise(3), f = new HeightField((x, z) => n.fbm(x * 0.05, z * 0.05) * 6, 128, 64); for (const _ of f.fill());
  const p = new PhysicsWorld(f); p.step(1 / 60)
  for (let i = 0; i < 40; i++) {
    const x = (i * 7.7) % 100 - 50, z = (i * 13.3) % 100 - 50, h = p.ray({ x, y: 50, z }, { x: 0, y: -1, z: 0 }, 200)
    assert.ok(Math.abs(50 - h.dist - f.at(x, z)) < 0.35, `${x},${z}: ${50 - h.dist} vs ${f.at(x, z)}`)
  }
  p.dispose()
})

test('crossing traffic never shares a green light', () => {
  for (let t = 0; t < 90; t += 0.1) assert.ok(!(signal(0, t) > 0 && signal(1, t) > 0))
})

test('action vector matches its layout', () => {
  assert.equal(ACTION_LAYOUT.length, ACTION_DIM)
  assert.deepEqual(encodeAction({ fwd: 1, side: -1, jump: true, sprint: false, use: false, yaw: 0.1, pitch: 0, driving: true }), [0, 0, 0, 0, 0, 0.1, 0, 1, 1, -1, 1, 0])
})

test('paths', () => {
  assert.equal(nearestOnPath([[0, 0, 0], [10, 0, 5]], 5, 3).d, 3)
  assert.equal(nearestOnPath([[0, 0, 0], [10, 0, 5]], 5, 3).y, 2.5)
  assert.ok(smoothPath([[0, 0], [30, 0], [30, 30]], 5).length > 8)
})
