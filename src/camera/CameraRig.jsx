import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, Quaternion, Euler } from 'three'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'
import { damp, clamp } from '../core/noise.js'
import { EYE } from '../player/PlayerController.jsx'

/** Smoothed first-person camera on foot, spring-arm chase camera in the truck. */
export function CameraRig({ world }) {
  const { camera } = useThree()
  const s = useMemo(() => ({ q: new Quaternion(), qt: new Quaternion(), e: new Euler(0, 0, 0, 'YXZ'), y: null, bob: 0, amp: 0, fov: 70, roll: 0, arm: 6, look: new Vector3(), at: new Vector3(), d: new Vector3() }), [world]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, raw) => {
    if (runtime.shot) { camera.position.set(...runtime.shot.p); camera.lookAt(...runtime.shot.t); camera.getWorldDirection(runtime.look); return }
    const dt = Math.min(raw, 0.1), { settings, phase } = useStore.getState()
    if (phase === 'paused') return
    s.e.set(runtime.pitch, runtime.yaw, 0); s.qt.setFromEuler(s.e)
    s.q.slerp(s.qt, 1 - Math.exp(-28 * dt))
    runtime.look.set(0, 0, -1).applyQuaternion(s.qt)

    if (runtime.driving) {
      s.y = null
      const b = world.physics.truck.body.translation()
      s.at.set(b.x, b.y + 1.5, b.z)
      s.d.set(0, 0, 1).applyQuaternion(s.q)
      if (s.d.y < -0.1) { s.d.y = -0.1; s.d.normalize() }
      const hit = world.physics.ray(s.at, s.d, 7.2, world.physics.truck.body)
      s.arm = damp(s.arm, hit ? Math.max(1.6, hit.dist - 0.35) : 6.8, hit && hit.dist < s.arm ? 25 : 4, dt)
      camera.position.copy(s.at).addScaledVector(s.d, s.arm)
      const g = world.field.at(camera.position.x, camera.position.z) + 0.4
      if (camera.position.y < g) camera.position.y = g
      camera.lookAt(s.at)
    } else {
      // vertical smoothing hides steps; walking adds a small bob
      const y = runtime.pos.y
      s.y = s.y === null || Math.abs(s.y - y) > 1.5 ? y : damp(s.y, y, runtime.grounded ? 16 : 60, dt)
      const sp = runtime.grounded ? runtime.speed : 0
      s.bob += sp * dt * 1.55; s.amp = damp(s.amp, settings.bob ? clamp(sp / 6) : 0, 8, dt)
      s.roll = damp(s.roll, settings.bob ? clamp((Math.cos(runtime.yaw) * runtime.vel.x - Math.sin(runtime.yaw) * runtime.vel.z) * 0.002, -0.012, 0.012) : 0, 6, dt)
      camera.position.set(runtime.pos.x, s.y + EYE + Math.sin(s.bob * 2) * 0.035 * s.amp, runtime.pos.z)
      camera.position.x += Math.cos(runtime.yaw) * Math.cos(s.bob) * 0.025 * s.amp; camera.position.z -= Math.sin(runtime.yaw) * Math.cos(s.bob) * 0.025 * s.amp
      camera.quaternion.copy(s.q); camera.rotateZ(-s.roll)
    }
    const fov = settings.fov + (runtime.driving ? clamp(runtime.speed / 40) * 12 : clamp((runtime.speed - 3) / 4) * 6)
    s.fov = damp(s.fov, fov, 6, dt)
    if (Math.abs(camera.fov - s.fov) > 0.01) { camera.fov = s.fov; camera.updateProjectionMatrix() }
  }, -2)
  return null
}
