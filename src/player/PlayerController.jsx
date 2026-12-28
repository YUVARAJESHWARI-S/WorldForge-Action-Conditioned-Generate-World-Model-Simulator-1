import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'
import { input, axis, held, pressed } from './input.js'
import { damp, clamp } from '../core/noise.js'
import { findTarget, interact, updateHeld } from './interaction.js'
import { driveTruck } from '../vehicles/drive.js'
import { encodeAction } from '../ai/actionVector.js'

const WALK = 1.9, RUN = 6.2, JUMP = 5.2, G = 13.5
export const EYE = 1.68

/** First-person walker: acceleration, gravity, slopes, steps, jumping and pushing loose objects. */
export function PlayerController({ world }) {
  const s = useRef({ v: new Vector3(), vy: 0, coyote: 0, air: 0, t: 0 })

  useEffect(() => {
    const [x, z, yaw] = world.def.spawn, y = world.field.at(x, z)
    world.physics.walker.setTranslation({ x, y: y + 0.95, z })
    runtime.pos.set(x, y, z); runtime.vel.set(0, 0, 0); runtime.yaw = yaw; runtime.pitch = 0; runtime.driving = false
    s.current = { v: new Vector3(), vy: 0, coyote: 0, air: 0, t: 0 }
    input.look.x = input.look.y = 0
  }, [world])

  useFrame((_, raw) => {
    const st = useStore.getState(), dt = Math.min(raw, 0.1), p = s.current, ph = world.physics
    if (st.phase !== 'playing') return

    // look
    const sens = 0.0021 * st.settings.sensitivity
    runtime.yaw -= input.look.x * sens
    runtime.pitch = clamp(runtime.pitch - input.look.y * sens * (st.settings.invertY ? -1 : 1), -1.5, 1.5)
    const lookDelta = { x: input.look.x, y: input.look.y }
    input.look.x = input.look.y = 0

    const fwd = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']), side = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'])
    const sprint = held('ShiftLeft') || held('ShiftRight'), space = held('Space')
    runtime.action = encodeAction({ fwd, side, jump: space, sprint, use: input.keys.has('KeyE'), yaw: lookDelta.x * sens, pitch: lookDelta.y * sens, driving: runtime.driving })

    if (!runtime.freeze) {
      if (runtime.driving) driveTruck(world, dt, fwd, side, space, sprint)
      else {
        const sin = Math.sin(runtime.yaw), cos = Math.cos(runtime.yaw), L = Math.hypot(fwd, side) || 1
        const inWater = world.def.water && runtime.pos.y < world.def.water.level - 0.35 ? 0.45 : 1
        const max = (sprint && fwd > 0 ? RUN : WALK * (sprint ? 1.8 : 1.35)) * inWater * (fwd < 0 ? 0.75 : 1)
        const tx = (-sin * fwd + cos * side) / L * max, tz = (-cos * fwd - sin * side) / L * max
        const k = runtime.grounded ? (fwd || side ? 9 : 12) : 1.6
        p.v.x = damp(p.v.x, tx, k, dt); p.v.z = damp(p.v.z, tz, k, dt)
        p.coyote = runtime.grounded ? 0.12 : p.coyote - dt
        p.jumpBuf = pressed('Space') ? 0.12 : (p.jumpBuf ?? 0) - dt
        if (p.jumpBuf > 0 && p.coyote > 0) { p.vy = JUMP; p.coyote = 0; p.jumpBuf = 0 } else if (runtime.grounded && p.vy < 0) p.vy = -1.5
        p.vy = Math.max(-45, p.vy - G * dt)
        const before = ph.walker.translation()
        const r = ph.moveWalker({ x: p.v.x * dt, y: p.vy * dt, z: p.v.z * dt })
        runtime.grounded = r.grounded
        if (p.vy > 0 && r.move.y < p.vy * dt * 0.4) p.vy = 0                       // bumped a ceiling
        const t = ph.walker.translation(), lim = world.field.size / 2 - 14
        const x = clamp(t.x, -lim, lim), z = clamp(t.z, -lim, lim), g = world.field.at(x, z)
        const y = t.y < g + 0.5 ? g + 0.95 : t.y                                   // never fall through the world
        ph.walker.setTranslation({ x, y, z })
        // lose the speed that a wall took away
        if (dt > 0) { p.v.x = damp(p.v.x, (x - before.x) / dt, 20, dt); p.v.z = damp(p.v.z, (z - before.z) / dt, 20, dt) }
        runtime.pos.set(x, y - 0.9, z); runtime.vel.set(p.v.x, p.vy, p.v.z); runtime.speed = Math.hypot(p.v.x, p.v.z)
        p.step = (p.step ?? 0) + runtime.speed * dt
        if (p.step > 2.1 && runtime.grounded) { p.step = 0; if (sprint) runtime.puffs?.emit(runtime.pos.x, runtime.pos.y + 0.1, runtime.pos.z, 0.35, 0.16 * (1 - runtime.wx.wet)) }
      }
      ph.step(dt); runtime.clock += dt
    }
    updateHeld(world, dt)
    if ((p.t -= dt) < 0) { p.t = 0.1; findTarget(world) }
    if (pressed('KeyE')) interact(world, 'use')
    if (pressed('KeyF') || pressed('Mouse0')) interact(world, 'throw')
    if (pressed('KeyR') && runtime.driving) interact(world, 'reset')
    if (pressed('KeyH')) st.setSetting({ hud: !st.settings.hud })
  }, -3)
  return null
}
