import { Vector3, Quaternion } from 'three'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'

const eye = new Vector3(), tmp = new Vector3(), q = new Quaternion()
let holding = null

const say = prompt => { if (useStore.getState().prompt !== prompt) useStore.setState({ prompt }) }

/** What is in front of the player: truck, switch or a loose object. */
export function findTarget(world) {
  runtime.target = null
  if (runtime.driving) return say(null)
  if (holding) return say('F  Throw   ·   E  Put down')
  eye.copy(runtime.pos); eye.y += 1.6
  const tr = world.physics.truck.body.translation()
  if (Math.hypot(tr.x - eye.x, tr.z - eye.z) < 3.4 && Math.abs(tr.y - eye.y) < 3) { runtime.target = { type: 'truck' }; return say('E  Drive') }
  for (const s of world.switches) if (Math.hypot(s.pos[0] - eye.x, s.pos[2] - eye.z) < 2.6 && Math.abs(s.pos[1] - eye.y) < 3) { runtime.target = { type: 'switch', s }; return say(`E  ${s.label(useStore.getState().power)}`) }
  let best = 0.86, hit = null
  for (const p of world.physics.props) {
    const t = p.body.translation(); tmp.set(t.x, t.y, t.z).sub(eye); const d = tmp.length()
    if (d < 2.8) { const c = tmp.dot(runtime.look) / d; if (c > best - (d < 1.4 ? 0.2 : 0)) { best = c; hit = p } }
  }
  if (hit) { runtime.target = { type: 'prop', p: hit }; return say(hit.mass < 60 ? 'E  Pick up' : 'E  Push') }
  say(null)
}

export function interact(world, what) {
  const t = runtime.target
  if (runtime.driving) {
    if (what === 'use') leaveTruck(world)
    if (what === 'reset') { const b = world.physics.truck.body, p = b.translation(), yaw = runtime.truckYaw ?? 0; b.setTranslation({ x: p.x, y: world.field.at(p.x, p.z) + 1.3, z: p.z }, true); b.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true) }
    return
  }
  if (holding) { release(what === 'throw' ? 9 : 0); return }
  if (!t) return
  if (what === 'throw') { if (t.type === 'prop') shove(t.p, 5); return }
  if (t.type === 'truck') { runtime.driving = true; world.physics.walker.setTranslation({ x: 0, y: 600, z: 0 }); useStore.setState({ driving: true, prompt: null }) }
  else if (t.type === 'switch') { const on = !useStore.getState().power; useStore.setState({ power: on }); useStore.getState().notify(t.s.done(on)) }
  else if (t.p.mass < 60) { holding = t.p; holding.body.setGravityScale(0, true) }
  else shove(t.p, 3)
}

function shove(p, v) { const m = p.body.mass(); p.body.applyImpulse({ x: runtime.look.x * v * m * 0.5, y: 0.8 * m, z: runtime.look.z * v * m * 0.5 }, true) }

export function updateHeld(world, dt) {
  if (!holding) return
  if (!world.physics.props.includes(holding) || runtime.driving) { holding = null; return }
  const t = holding.body.translation()
  tmp.copy(runtime.pos); tmp.y += 1.45; tmp.addScaledVector(runtime.look, 1.55 + holding.size[0] * 0.4)
  tmp.sub(t).multiplyScalar(Math.min(14, 0.6 / Math.max(dt, 0.01)))
  if (tmp.length() > 40) { release(0); return }
  holding.body.setLinvel(tmp, true); holding.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  q.set(0, Math.sin(runtime.yaw / 2), 0, Math.cos(runtime.yaw / 2)); holding.body.setRotation(q, true)
}

function release(v) {
  holding.body.setGravityScale(1, true)
  holding.body.setLinvel({ x: runtime.vel.x + runtime.look.x * v, y: runtime.look.y * v + v * 0.18, z: runtime.vel.z + runtime.look.z * v }, true)
  if (v) holding.body.setAngvel({ x: 3, y: 1, z: 2 }, true)
  holding = null
}

function leaveTruck(world) {
  const b = world.physics.truck.body, p = b.translation(), yaw = runtime.truckYaw ?? 0
  // first free spot beside the truck, driver's side first
  for (const s of [-2, 2, -3.2, 3.2]) {
    const x = p.x + Math.cos(yaw) * s, z = p.z - Math.sin(yaw) * s
    const y = Math.max(world.field.at(x, z), p.y - 1.2)
    if (s !== 3.2 && world.physics.ray({ x: p.x, y: p.y + 0.6, z: p.z }, { x: Math.sign(s) * Math.cos(yaw), y: 0, z: -Math.sign(s) * Math.sin(yaw) }, Math.abs(s) + 0.4, b)) continue
    world.physics.walker.setTranslation({ x, y: y + 1.05, z }); runtime.pos.set(x, y, z); break
  }
  runtime.driving = false; runtime.speed = 0
  useStore.setState({ driving: false })
}
export const dropHeld = () => { holding = null }
