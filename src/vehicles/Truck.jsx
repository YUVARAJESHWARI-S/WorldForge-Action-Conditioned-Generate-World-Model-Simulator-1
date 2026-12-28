import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { carGeometry } from './carGeometry.js'
import { carMaterials } from './materials.js'
import { runtime } from '../core/runtime.js'
import { parkTruck } from './drive.js'

/** The pickup you can drive (E). Visuals follow the physics body and each suspended wheel. */
export function Truck({ world }) {
  const g = useMemo(() => carGeometry('pickup'), []), m = useMemo(carMaterials, [])
  const paint = useMemo(() => { const p = m.paint.clone(); p.onBeforeCompile = m.paint.onBeforeCompile; p.customProgramCacheKey = m.paint.customProgramCacheKey; p.color.set(world.def.truckColor ?? 0x7d1f16); return p }, [m, world])
  const root = useRef(), wheels = useRef([])
  useFrame(() => {
    const { body, ctl } = world.physics.truck, p = body.translation(), q = body.rotation()
    if (!runtime.driving) parkTruck(world)
    root.current.position.set(p.x, p.y, p.z); root.current.quaternion.set(q.x, q.y, q.z, q.w)
    wheels.current.forEach((w, i) => {
      const c = ctl.wheelChassisConnectionPointCs(i)
      w.position.set(c.x, c.y - (ctl.wheelSuspensionLength(i) ?? 0.3), c.z)
      w.rotation.set(0, ctl.wheelSteering(i) ?? 0, 0)
      w.children[0].rotation.x = -(ctl.wheelRotation(i) ?? 0)
    })
  }, -1)
  const night = runtime
  return (
    <group ref={root}>
      <group position={[0, -g.dim.r - 0.35, 0]}>
        <mesh geometry={g.paint} material={paint} castShadow receiveShadow />
        <mesh geometry={g.glass} material={m.glass} />
        <mesh geometry={g.trim} material={m.trim} castShadow />
        <mesh geometry={g.head} material={m.head} />
        <mesh geometry={g.tail} material={m.tail} />
      </group>
      {[0, 1, 2, 3].map(i => (
        <group key={i} ref={r => { if (r) wheels.current[i] = r }}>
          <group><mesh geometry={g.wheel.tyre} material={m.tyre} castShadow /><mesh geometry={g.wheel.rim} material={m.rim} /></group>
        </group>
      ))}
      <Headlights state={night} />
    </group>
  )
}

function Headlights({ state }) {
  const l = useRef()
  useFrame(() => { if (l.current) l.current.intensity = state.driving ? 900 * state.night : 0 })
  const target = useRef()
  return <>
    <spotLight ref={r => { l.current = r; if (r && target.current) r.target = target.current }} position={[0, 0.35, -2.8]} angle={0.62} penumbra={0.7} decay={2} distance={75} color={0xfff0d8} intensity={0} />
    <object3D ref={r => { target.current = r; if (r && l.current) l.current.target = r }} position={[0, -1.6, -16]} />
  </>
}
