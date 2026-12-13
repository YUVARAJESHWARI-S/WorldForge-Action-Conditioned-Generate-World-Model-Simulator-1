import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const rand = i => { const x = Math.sin(i * 57.3) * 43758.5; return x - Math.floor(x) }
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }
// one floor, three window bays
function floorTex(lit, wall) {
  return tex(384, 128, g => {
    g.fillStyle = lit ? '#000' : wall; g.fillRect(0, 0, 384, 128)
    if (!lit) for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,45,30,${rand(i) * 0.12})`; g.fillRect(rand(i + 1) * 384, rand(i + 2) * 128, 2, 4 + rand(i + 3) * 14) }
    for (let k = 0; k < 3; k++) {
      const x = k * 128 + 30
      if (lit) { g.fillStyle = rand(k + wall.charCodeAt(2)) > 0.4 ? '#ffc976' : '#000'; g.fillRect(x, 34, 68, 66); continue }
      g.fillStyle = '#5b4636'; g.fillRect(x - 4, 30, 76, 74)
      const gr = g.createLinearGradient(x, 34, x + 68, 100); gr.addColorStop(0, '#9fc0d0'); gr.addColorStop(1, '#1d2c38'); g.fillStyle = gr; g.fillRect(x, 34, 68, 66)
      g.fillStyle = '#2b2b2b'; for (let b = 1; b < 6; b++) g.fillRect(x + b * 11, 34, 2, 66); g.fillRect(x, 64, 68, 2)
    }
    if (!lit) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 122, 384, 6) }
  })
}
const SHOPS = ['முருகன் ஸ்டோர்ஸ்', 'அன்னை மெஸ்', 'குமரன் டெக்ஸ்டைல்ஸ்', 'செல்வி மெடிக்கல்ஸ்', 'டீ கடை']
const signTex = (name, i) => tex(384, 128, g => {
  g.fillStyle = '#3a332c'; g.fillRect(0, 0, 384, 128); g.fillStyle = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a'][i]; g.fillRect(0, 0, 384, 46)
  g.fillStyle = '#fff'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText(name, 192, 33)
  for (let k = 0; k < 40; k++) { g.fillStyle = `hsl(${rand(k + i) * 360},50%,50%)`; g.fillRect(12 + (k % 10) * 37, 56 + Math.floor(k / 10) * 17, 24, 13) }
})

function Building({ b, i, night, mats }) {
  const floors = Math.round(b.h / 2), h = floors * 2, face = b.x < 44 ? 1 : -1, m = mats.walls[i % mats.walls.length]
  const map = useMemo(() => [m.day, m.lit].map(t => { const c = t.clone(); c.repeat.set(1, floors); c.needsUpdate = true; return c }), [m, floors])
  const [slabs, rails] = useMemo(() => {
    const slab = [], rail = [], box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
    for (let f = 0; f < floors; f++) {
      const y = 2.2 + f * 2, len = f % 2 ? 6.3 : 4
      slab.push(box(0.7, 0.14, len, face * 3.3, y, 0)); rail.push(box(0.05, 0.08, len, face * 3.62, y + 0.65, 0))
      for (const z of [-1.9, -0.95, 0, 0.95, 1.9]) rail.push(box(0.05, 0.6, 0.05, face * 3.62, y + 0.35, z))
    }
    return [mergeGeometries(slab), mergeGeometries(rail)]
  }, [floors, face])
  return <group position={[b.x, 0.5, b.z]}>
    <mesh position-y={h / 2 + 2} castShadow receiveShadow><boxGeometry args={[6, h, 6.5]} /><meshStandardMaterial map={map[0]} emissive="#fff" emissiveMap={map[1]} emissiveIntensity={night ? 1 : 0} roughness={0.9} /></mesh>
    <mesh position-y={1} castShadow><boxGeometry args={[5.9, 2, 6.4]} /><meshStandardMaterial map={mats.signs[i % 5]} emissive="#fff" emissiveMap={mats.signs[i % 5]} emissiveIntensity={night ? 0.5 : 0} /></mesh>
    <Box p={[face * 3.4, 2, 0]} s={[1, 0.12, 6.5]} c={['#b71c1c', '#1e5f74', '#8d6e63'][i % 3]} />
    <mesh geometry={slabs}><meshStandardMaterial color="#d8d2c4" /></mesh>
    <mesh geometry={rails}><meshStandardMaterial color="#333" /></mesh>
    <Box p={[0, h + 2.25, 0]} s={[6.3, 0.5, 6.8]} c="#cfc6b4" />
    <mesh position={[-1.5, h + 3.4, (i % 3) - 1]} castShadow><cylinderGeometry args={[0.8, 0.85, 1.6, 14]} /><meshStandardMaterial color="#17181a" roughness={0.4} /></mesh>
    <Box p={[1.5, h + 3.2, 1.5]} s={[2, 1.6, 2]} c="#bfb4a0" />
  </group>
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
  const mats = useMemo(() => ({ walls: ['#e9d8b4', '#d99c85', '#a9c9c2', '#e8c65a', '#d5d3cf', '#c4806a'].map(c => ({ day: floorTex(false, c), lit: floorTex(true, c) })), signs: SHOPS.map(signTex) }), [])
  const blocks = useMemo(() => [27, 35, 53, 62, 71, 80].flatMap((x, i) => Array.from({ length: 13 }, (_, j) => ({ x, z: j * 9 - 54, h: 4 + rand(i * 20 + j) * (x > 50 ? 20 : 7), c: ['#f1e3c6', '#e8b7a0', '#b9d3cf', '#f3d36b', '#d9d9de', '#cf8f77'][(i + j) % 6] }))).filter(b => !(b.x === 35 && Math.abs(b.z) < 30)), [])
  return <group>
    <Box p={[57, 0.35, 0]} s={[68, 0.4, 124]} c="#9a958b" />
    <Box p={[44, 0.58, 0]} s={[7, 0.1, 124]} c="#2e3033" />
    {Array.from({ length: 24 }, (_, i) => <Box key={i} p={[44, 0.65, i * 5 - 58]} s={[0.2, 0.05, 2]} c="#eee" />)}
    {blocks.map((b, i) => <Building key={i} b={b} i={i} night={night} mats={mats} />)}
    {/* temple gopuram */}
    {Array.from({ length: 7 }, (_, i) => <Box key={i} p={[34, 1.6 + i * 2.1, -18]} s={[8 - i * 0.8, 2, 5 - i * 0.4]} c={['#d9534f', '#f0ad4e', '#2e8b8b', '#e7d3a1'][i % 4]} />)}
    {Array.from({ length: 7 }, (_, i) => Array.from({ length: 9 - i }, (_, k) => <Box key={i + '-' + k} p={[34 - (8 - i * 0.8) / 2 - 0.1, 1.6 + i * 2.1, -18 + (k - (8 - i) / 2) * 0.5]} s={[0.3, 1.3, 0.28]} c={['#f6e7b0', '#3b7dd8', '#e85d75', '#4caf50'][(i + k) % 4]} />))}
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
