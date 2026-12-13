import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PLACES } from './places.js'

const B = ({ p, s, c }) => <mesh position={p} castShadow receiveShadow><boxGeometry args={s} /><meshStandardMaterial color={c} /></mesh>
const Cyl = ({ p, a, c, ...r }) => <mesh position={p} castShadow {...r}><cylinderGeometry args={a} /><meshStandardMaterial color={c} /></mesh>

function Sign({ text, y }) {
  const map = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96
    const g = c.getContext('2d'); g.fillStyle = '#10251f'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText(text, 256, 64, 490)
    return new THREE.CanvasTexture(c)
  }, [text])
  return <sprite position={[0, y, 0]} scale={[9, 1.7, 1]}><spriteMaterial map={map} /></sprite>
}

const Windows = ({ h, w = 10 }) => Array.from({ length: Math.floor(h / 2) }, (_, f) => <B key={f} p={[-w / 2 - 0.02, 1.4 + f * 2, 0]} s={[0.1, 0.9, 8]} c="#26404f" />)
const Main = ({ p, w = 10 }) => <><B p={[0, p.h / 2, 0]} s={[w, p.h, 10]} c={p.color} /><Windows h={p.h} w={w} /><B p={[0, p.h + 0.2, 0]} s={[w + 0.4, 0.4, 10.4]} c="#ddd5c5" /></>
const Vehicles = ({ n, bus }) => Array.from({ length: n }, (_, i) => <group key={i} position={[-4 + i * (8 / n), 0, 2]}>
  <B p={[0, bus ? 1.1 : 0.7, 0]} s={bus ? [1.6, 1.8, 5] : [1.1, 0.8, 1.8]} c={bus ? (i % 2 ? '#2e7d32' : '#b3362b') : '#f2c318'} />
  <B p={[0, bus ? 2.1 : 1.3, 0]} s={bus ? [1.65, 0.2, 5] : [1.15, 0.4, 1.5]} c="#222" />
</group>)
const Roof = ({ y }) => <><B p={[0, y, 0]} s={[11, 0.3, 10]} c="#8d99a3" />{[-5, 5].map(x => [-4, 4].map(z => <B key={x + z} p={[x, y / 2, z]} s={[0.3, y, 0.3]} c="#555" />))}</>
const Tree = ({ p }) => <group position={p}><Cyl p={[0, 1, 0]} a={[0.2, 0.3, 2, 6]} c="#5a4030" /><mesh position={[0, 2.8, 0]} castShadow><icosahedronGeometry args={[1.4, 1]} /><meshStandardMaterial color="#2f6b2a" flatShading /></mesh></group>

function Place({ p }) {
  const k = p.key
  return <group position={[p.x, 0.55, p.z]}>
    {k === 'bus stand' ? <><Roof y={4} /><Vehicles n={4} bus /></>
      : k === 'auto stand' ? <><Roof y={3} /><Vehicles n={5} /></>
      : k === 'petrol' ? <><Roof y={4} />{[-2, 2].map(x => <B key={x} p={[x, 0.8, 0]} s={[0.8, 1.6, 0.5]} c={p.color} />)}</>
      : k === 'park' ? <><B p={[0, 0.1, 0]} s={[13, 0.2, 13]} c={p.color} />{[-4, 0, 4].map(x => <Tree key={x} p={[x, 0, x === 0 ? 4 : -3]} />)}</>
      : k === 'stadium' ? <><Cyl p={[0, 2, 0]} a={[7.5, 6.5, 4, 32, 1, true]} c={p.color} /><Cyl p={[0, 0.2, 0]} a={[6.4, 6.4, 0.2, 32]} c="#4c9a3a" /><B p={[0, 0.35, 0]} s={[1, 0.1, 4]} c="#d2b48c" /></>
      : k === 'market' ? Array.from({ length: 9 }, (_, i) => <group key={i} position={[(i % 3) * 4 - 4, 0, Math.floor(i / 3) * 4 - 4]}><B p={[0, 0.6, 0]} s={[2.4, 1.2, 2]} c="#8b5a2b" /><B p={[0, 2.6, 0]} s={[3, 0.2, 2.6]} c={i % 2 ? '#c0392b' : p.color} /><B p={[0, 1.4, 0]} s={[2, 0.4, 1.6]} c={['#e67e22', '#27ae60', '#c0392b'][i % 3]} /></group>)
      : <Main p={p} />}
    {k === 'hospital' && <><B p={[-5.2, 9, 0]} s={[0.2, 2.6, 0.8]} c="#d32f2f" /><B p={[-5.2, 9, 0]} s={[0.2, 0.8, 2.6]} c="#d32f2f" /></>}
    {k === 'church' && <><B p={[-3, 8, 0]} s={[2.5, 16, 2.5]} c={p.color} /><B p={[-3, 17.5, 0]} s={[0.3, 2.5, 0.3]} c="#444" /><B p={[-3, 18, 0]} s={[0.3, 0.3, 1.4]} c="#444" /></>}
    {k === 'mosque' && <><mesh position={[0, p.h, 0]}><sphereGeometry args={[3, 24, 12, 0, 7, 0, 1.6]} /><meshStandardMaterial color="#e8e2cc" /></mesh>{[-4.5, 4.5].map(z => <Cyl key={z} p={[-4.5, 6, z]} a={[0.4, 0.5, 12, 12]} c="#e8e2cc" />)}</>}
    {(k === 'school' || k === 'college') && <><Cyl p={[-8, 3, 4]} a={[0.08, 0.08, 6, 6]} c="#ddd" /><B p={[-8, 5.6, 4.7]} s={[0.05, 0.8, 1.4]} c="#ff9933" /><Tree p={[-7, 0, -4]} /></>}
    {k === 'fire' && <B p={[-7, 1.2, 0]} s={[2, 2, 4.5]} c="#e53935" />}
    <Sign text={p.sign} y={k === 'church' ? 21 : Math.max(p.h, 4) + 2.2} />
  </group>
}

function Metro() {
  const train = useRef()
  useFrame(({ clock }) => { train.current.position.z = ((clock.elapsedTime * 12) % 140) - 70 })
  return <group position={[145, 0, 0]}>
    <B p={[0, 8, 0]} s={[3.5, 0.6, 130]} c="#b0b5b9" />
    {Array.from({ length: 10 }, (_, i) => <B key={i} p={[0, 4, i * 13 - 58]} s={[1, 8, 1]} c="#9aa0a4" />)}
    <group ref={train}>{[0, 7, 14].map(z => <B key={z} p={[0, 9.6, z]} s={[2.4, 2.4, 6.6]} c="#1e88e5" />)}</group>
  </group>
}

export default function Places() {
  return <group>
    <B p={[121, 0.34, 0]} s={[62, 0.4, 130]} c="#a39d92" />
    <B p={[90, 0.6, 0]} s={[6, 0.1, 128]} c="#2e3033" />
    {PLACES.map(p => <Place key={p.key} p={p} />)}
    <Metro />
  </group>
}
