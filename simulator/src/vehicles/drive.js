import { Vector3, Quaternion } from 'three'
import { runtime } from '../core/runtime.js'
import { clamp, damp } from '../core/noise.js'

const q = new Quaternion(), f = new Vector3(), r = new Vector3(), v = new Vector3()
let steer = 0

/** Engine, brakes, steering, tyre slip. Slip lays skid marks and throws dust. */
export function driveTruck(world, dt, throttle, turn, handbrake, boost) {
  const { body, ctl } = world.physics.truck
  const rot = body.rotation(), lv = body.linvel(), p = body.translation()
  q.set(rot.x, rot.y, rot.z, rot.w); f.set(0, 0, -1).applyQuaternion(q); r.set(1, 0, 0).applyQuaternion(q); v.set(lv.x, lv.y, lv.z)
  const speed = v.dot(f)
  runtime.truckYaw = Math.atan2(-f.x, -f.z)
  steer = damp(steer, -turn * 0.56 / (1 + Math.abs(speed) * 0.075), 7, dt)
  const wet = 1 - 0.3 * runtime.wx.wet
  const braking = throttle !== 0 && Math.sign(throttle) !== Math.sign(speed) && Math.abs(speed) > 1.5
  const force = braking ? 0 : throttle * (throttle > 0 ? 3300 * clamp(1 - speed / (boost ? 46 : 30)) : 2600 * clamp(1 + speed / 9)) * (boost ? 1.5 : 1)
  for (let i = 0; i < 4; i++) {
    const rear = i > 1
    ctl.setWheelSteering(i, rear ? 0 : steer)
    ctl.setWheelEngineForce(i, -force * (rear ? 0.62 : 0.38))          // Rapier drives towards +z; our front is -z
    ctl.setWheelBrake(i, handbrake ? (rear ? 75 : 6) : braking ? 42 : throttle === 0 ? 3 : 0)
    ctl.setWheelFrictionSlip(i, (handbrake && rear ? 0.85 : 1.9) * wet)
    ctl.setWheelSideFrictionStiffness(i, handbrake && rear ? 0.45 : 0.95)
  }
  wheelEffects(world, dt, speed, handbrake, braking, throttle)
  // keep it inside the world
  const lim = world.field.size / 2 - 16
  if (Math.abs(p.x) > lim || Math.abs(p.z) > lim) { body.setTranslation({ x: clamp(p.x, -lim, lim), y: p.y, z: clamp(p.z, -lim, lim) }, true); body.setLinvel({ x: 0, y: lv.y, z: 0 }, true) }
  if (p.y < world.field.at(p.x, p.z) - 1) body.setTranslation({ x: p.x, y: world.field.at(p.x, p.z) + 1.2, z: p.z }, true)
  runtime.pos.set(p.x, p.y - 0.6, p.z); runtime.vel.copy(v); runtime.speed = v.length()
  // the view swings round behind the truck while driving
  if (Math.abs(speed) > 3) { let d = runtime.truckYaw - runtime.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); runtime.yaw += d * (1 - Math.exp(-1.7 * dt)); runtime.pitch = damp(runtime.pitch, -0.16, 0.8, dt) }
}

export function parkTruck(world) {
  const { ctl } = world.physics.truck
  for (let i = 0; i < 4; i++) { ctl.setWheelEngineForce(i, 0); ctl.setWheelBrake(i, 60) }
}

function wheelEffects(world, dt, speed, handbrake, braking, throttle) {
  const { ctl } = world.physics.truck
  const lateral = Math.abs(v.dot(r))
  for (let i = 0; i < 4; i++) {
    if (!ctl.wheelIsInContact(i)) { runtime.skids?.lift(i); continue }
    const c = ctl.wheelContactPoint(i), n = ctl.wheelContactNormal(i), rear = i > 1
    const slip = clamp((lateral - 1.6) / 3.5) + (handbrake && rear ? clamp(Math.abs(speed) / 7) : 0) + (braking ? clamp((Math.abs(speed) - 6) / 10) : 0) + (rear && throttle && Math.abs(speed) < 2.2 && Math.abs(speed) > 0.3 ? 0.35 : 0)
    if (slip > 0.12) runtime.skids?.mark(i, c, n, r, Math.min(1, slip)); else runtime.skids?.lift(i)
    const loose = world.surface(c.x, c.z)                                     // 0 = asphalt, 1 = dirt
    const amount = (loose * clamp(Math.abs(speed) / 14) * 0.35 + slip * (0.25 + loose * 0.5)) * (1 - runtime.wx.wet * 0.9)
    if (rear && amount > 0.04 && Math.random() < dt * 26) runtime.puffs?.emit(c.x, c.y + 0.25, c.z, 0.8 + amount * 1.4, Math.min(0.55, amount), loose)
  }
}
