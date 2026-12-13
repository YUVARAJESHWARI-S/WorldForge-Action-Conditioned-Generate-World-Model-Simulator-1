import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const rand = i => { const x = Math.sin(i * 57.3) * 43758.5; return x - Math.floor(x) }
function windows(lit) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'); g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 24; i++) { g.fillStyle = lit ? (rand(i) > 0.45 ? '#ffd27a' : '#000') : '#3d5566'; g.fillRect(8 + (i % 4) * 31, 7 + Math.floor(i / 4) * 21, 18, 13) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
const Box = ({ p, s, c, ...rest }) => <mesh position={p} castShadow receiveShadow {...rest}><boxGeometry args={s} /><meshStandardMaterial color={c} roughness={0.8} /></mesh>

function Vehicle({ i }) {
  const ref = useRef(), bus = i % 4 === 0, dir = i % 2 ? 1 : -1
  useFrame(({ clock }) => { ref.current.position.z = dir * (((clock.elapsedTime * (6 + rand(i) * 4) + i * 17) % 120) - 60) })
  return <group ref={ref} position={[44 + dir * 1.6, 0.6, 0]}>
    <Box p={[0, bus ? 1 : 0.5, 0]} s={bus ? [2, 2, 6] : [1.3, 0.8, 2]} c={bus ? '#b3362b' : '#f2c318'} />
    {!bus && <Box p={[0, 1.15, 0]} s={[1.35, 0.5, 1.7]} c="#1b1b1b" />}
    {[-1, 1].map(z => <Box key={z} p={[0, 0, z * (bus ? 2 : 0.7)]} s={[bus ? 2.1 : 1.4, 0.6, 0.6]} c="#111" />)}
  </group>
}

export default function City({ night }) {
  const [day, lit] = useMemo(() => [windows(false), windows(true)], [])
  const blocks = useMemo(() => [27, 35, 53, 62, 71, 80].flatMap((x, i) => Array.from({ length: 13 }, (_, j) => ({ x, z: j * 9 - 54, h: 4 + rand(i * 20 + j) * (x > 50 ? 20 : 7), c: ['#f1e3c6', '#e8b7a0', '#b9d3cf', '#f3d36b', '#d9d9de', '#cf8f77'][(i + j) % 6] }))).filter(b => !(b.x === 35 && Math.abs(b.z) < 30)), [])
  return <group>
    <Box p={[57, 0.35, 0]} s={[68, 0.4, 124]} c="#9a958b" />
    <Box p={[44, 0.58, 0]} s={[7, 0.1, 124]} c="#2e3033" />
    {Array.from({ length: 24 }, (_, i) => <Box key={i} p={[44, 0.65, i * 5 - 58]} s={[0.2, 0.05, 2]} c="#eee" />)}
    {blocks.map((b, i) => <mesh key={i} position={[b.x, b.h / 2 + 0.5, b.z]} castShadow receiveShadow>
      <boxGeometry args={[6, b.h, 6.5]} /><meshStandardMaterial color={b.c} map={day} emissive="#fff" emissiveMap={lit} emissiveIntensity={night ? 1 : 0} />
    </mesh>)}
    {/* temple gopuram */}
    {Array.from({ length: 7 }, (_, i) => <Box key={i} p={[34, 1.6 + i * 2.1, -18]} s={[8 - i * 0.8, 2, 5 - i * 0.4]} c={['#d9534f', '#f0ad4e', '#2e8b8b', '#e7d3a1'][i % 4]} />)}
    {[-1, 0, 1].map(k => <mesh key={k} position={[34 + k, 16, -18]}><coneGeometry args={[0.35, 1.4, 8]} /><meshStandardMaterial color="#e6b422" metalness={0.8} roughness={0.3} /></mesh>)}
    {/* red station with clock tower */}
    <Box p={[35, 3.5, 6]} s={[7, 6, 18]} c="#a83a2c" /><Box p={[35, 6.8, 6]} s={[7.4, 0.5, 18.4]} c="#f4efe6" />
    <Box p={[35, 9, 6]} s={[3, 12, 3]} c="#a83a2c" />
    <mesh position={[33.4, 13, 6]} rotation-y={-Math.PI / 2}><circleGeometry args={[1, 24]} /><meshBasicMaterial color="#fffbe8" /></mesh>
    <mesh position={[35, 16.2, 6]} rotation-y={Math.PI / 4}><coneGeometry args={[2.3, 2.6, 4]} /><meshStandardMaterial color="#6d241c" /></mesh>
    {/* beach and lighthouse */}
    <Box p={[57, 0.3, 74]} s={[68, 0.4, 24]} c="#e3c98f" /><Box p={[57, 0.1, 102]} s={[90, 0.4, 32]} c="#1f6f8b" />
    {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[30, 1.5 + i * 2, 72]}><cylinderGeometry args={[1.5 - i * 0.08, 1.6 - i * 0.08, 2, 16]} /><meshStandardMaterial color={i % 2 ? '#fff' : '#c0392b'} /></mesh>)}
    <mesh position={[30, 18, 72]}><sphereGeometry args={[1, 16, 16]} /><meshBasicMaterial color={night ? '#fff2a8' : '#888'} /></mesh>
    {Array.from({ length: 10 }, (_, i) => <Vehicle key={i} i={i} />)}
  </group>
}
