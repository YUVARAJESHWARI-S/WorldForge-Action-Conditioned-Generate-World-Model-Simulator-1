import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useAnimations, useTexture, Environment, Lightformer, Stars, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Tree } from '@dgreenheck/ez-tree'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import City from './City.jsx'
import Places from './Places.jsx'
import { PLACES } from './places.js'
import { SPECIES } from './commands.js'

const rand = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x) }
const riv = z => Math.sin(z * 0.06) * 8
export const ground = (x, z) => x > 20 ? 0.55 : Math.sin(x * 0.09) * Math.cos(z * 0.07) * 1.5 + Math.max(0, Math.hypot(x, z) - 55) * 0.4 - Math.max(0, 1 - Math.abs(x - riv(z)) / 7) * 2.5 + 0.5

function paint(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t
}
const leafTex = () => paint(g => { for (let i = 0; i < 260; i++) { const a = rand(i) * 6.28, r = Math.sqrt(rand(i + 1)) * 110; g.fillStyle = `hsl(${75 + rand(i + 2) * 55},55%,${18 + rand(i + 3) * 28}%)`; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 16, 7, rand(i + 4) * 3, 0, 7); g.fill() } })
const frondTex = () => paint(g => { for (let y = 8; y < 250; y += 7) for (const d of [-1, 1]) { g.strokeStyle = `hsl(${85 + rand(y) * 30},55%,${24 + rand(y + d) * 22}%)`; g.lineWidth = 6; g.beginPath(); g.moveTo(128, y + 20); g.lineTo(128 + d * 115 * Math.sin(y / 256 * 3), y - 10); g.stroke() } g.fillStyle = '#6b7a2e'; g.fillRect(125, 0, 6, 256) })
const noiseTex = (base, light, n, len) => paint(g => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.fillStyle = light; for (let i = 0; i < n; i++) g.fillRect(rand(i) * 256, rand(i + 7) * 256, 2 + rand(i + 2) * 3, 2 + rand(i + 3) * len) })

function Many({ items, geo, map, color = '#fff', sway = 0 }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const o = new THREE.Object3D(); o.rotation.order = 'YXZ'
    items.forEach(([x, y, z, sx, sy, ry, rx = 0], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sx); o.rotation.set(rx, ry, 0); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix) })
    ref.current.instanceMatrix.needsUpdate = true
  }, [items])
  useFrame(({ clock }) => { ref.current.position.x = Math.sin(clock.elapsedTime * 1.5) * sway })
  return <instancedMesh ref={ref} args={[geo, null, items.length]} castShadow receiveShadow frustumCulled={false}><meshStandardMaterial map={map} color={color} roughness={0.85} alphaTest={0.4} side={THREE.DoubleSide} /></instancedMesh>
}

function Forest({ sway, snow }) {
  const d = useMemo(() => {
    const cross = () => mergeGeometries([0, 1.05, 2.1].map(a => new THREE.PlaneGeometry(1, 1).rotateY(a).rotateX(a / 3)))
    const frond = new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, 0.5, 0)
    const p = frond.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getY(i) ** 2 * 0.55)
    frond.computeVertexNormals()
    const spot = (i, min) => { for (let k = 0; ; k++) { const x = (rand(i + k * 37) - 0.5) * 130, z = (rand(i + k * 53 + 5) - 0.5) * 130; if (x < 21 && Math.abs(x - riv(z)) > min && !(Math.abs(x) < 14 && z > 8 && min > 5)) return [x, ground(x, z), z] } }
    const trunks = [], leaves = [], palms = [], fronds = [], ferns = [], rocks = [], flowers = []
    const real = []; for (let i = 0; i < 75; i++) { const [x, y, z] = spot(i + 300, 10); real.push([x, y, z, 12 + rand(i) * 9]) }
    for (let i = 0; i < 150; i++) { const [x, y, z] = spot(i, 28), h = 7 + rand(i) * 9; trunks.push([x, y + h / 2, z, 0.5 + rand(i + 1), h, rand(i) * 6]); for (let k = 0; k < 16; k++) { const s = 3 + rand(i + k) * 3; leaves.push([x + (rand(i * 16 + k) - 0.5) * 8, y + h + (rand(i * 17 + k) - 0.4) * 4, z + (rand(i * 19 + k) - 0.5) * 8, s, s, rand(k) * 6]) } }
    for (let i = 0; i < 45; i++) { const [x, y, z] = spot(i + 900, 6), h = 5 + rand(i) * 5; palms.push([x, y + h / 2, z, 0.3, h, 0]); for (let k = 0; k < 11; k++) fronds.push([x, y + h, z, 1.8, 4.5, k * 0.57, 0.7 + rand(k + i) * 0.7]) }
    for (let i = 0; i < 1300; i++) { const [x, y, z] = spot(i + 2000, 3.5), s = 0.5 + rand(i) * 1.3; for (let k = 0; k < 5; k++) ferns.push([x, y, z, s * 0.6, s * 1.4, k * 1.26 + i, 0.5 + rand(k + i) * 0.5]) }
    for (let i = 0; i < 260; i++) { const z = (rand(i) - 0.5) * 110, x = riv(z) + (rand(i + 3) - 0.5) * 11, s = 0.3 + rand(i + 4) * 1.1; rocks.push([x, ground(x, z), z, s, s * 0.6, i]) }
    for (let i = 0; i < 900; i++) { const [x, y, z] = spot(i + 5000, 4); flowers.push([x, y + 0.35, z, 0.18, 0.18, i, -1.2]) }
    for (let i = 0; i < 90; i++) { const x = (i % 30) * 2.6 - 38, y = Math.floor(i / 30) * 5; if (Math.abs(x) > 6) rocks.push([x, y, -58 - rand(i) * 3 - y / 3, 3 + rand(i) * 2, 3.5 + rand(i + 1) * 2, i]) }
    return { real, trunks, leaves, palms, fronds, ferns, rocks, flowers, cross: cross(), frond, trunk: new THREE.CylinderGeometry(0.3, 0.65, 1, 9), rock: new THREE.DodecahedronGeometry(1, 1), leaf: leafTex(), fr: frondTex(), bark: noiseTex('#4a3626', '#7b6248', 900, 40), stone: noiseTex('#6b6f64', '#4c5a38', 1800, 5) }
  }, [])
  const tint = snow ? '#e8f4ff' : '#ffffff'
  return <>
    <RealTrees spots={d.real} />
    <Many items={d.trunks} geo={d.trunk} map={d.bark} />
    <Many items={d.palms} geo={d.trunk} map={d.bark} color="#c9b48c" />
    <Many items={d.leaves} geo={d.cross} map={d.leaf} color={tint} sway={sway} />
    <Many items={d.fronds} geo={d.frond} map={d.fr} color={tint} sway={sway} />
    <Many items={d.ferns} geo={d.frond} map={d.fr} color={tint} sway={sway / 3} />
    <Many items={d.rocks} geo={d.rock} map={d.stone} />
    <Many items={d.flowers} geo={d.cross} color="#e0457b" />
  </>
}

function RealTrees({ spots }) {
  const meshes = useMemo(() => ['Oak Medium', 'Ash Medium', 'Aspen Medium'].flatMap((name, v) => {
    const t = new Tree(); t.loadPreset(name); t.options.seed = 11 + v; t.generate()
    const h = new THREE.Box3().setFromObject(t).max.y, list = spots.filter((_, i) => i % 3 === v), o = new THREE.Object3D()
    return [t.branchesMesh, t.leavesMesh].map(m => {
      const mat = m === t.leavesMesh ? new THREE.MeshStandardMaterial({ map: m.material.map, color: '#b5d98a', alphaTest: 0.5, side: THREE.DoubleSide }) : m.material
      const im = new THREE.InstancedMesh(m.geometry, mat, list.length)
      list.forEach(([x, y, z, tall], i) => { o.position.set(x, y - 0.2, z); o.scale.setScalar(tall / h); o.rotation.y = i * 2.4; o.updateMatrix(); im.setMatrixAt(i, o.matrix) })
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; return im
    })
  }), [spots])
  return meshes.map(m => <primitive key={m.uuid} object={m} />)
}

function Terrain({ snow }) {
  const [geo, map] = useMemo(() => {
    const g = new THREE.PlaneGeometry(220, 220, 180, 180).rotateX(-Math.PI / 2), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)))
    g.computeVertexNormals()
    const t = noiseTex('#2f4420', '#6f8038', 2500, 6); t.repeat.set(30, 30); return [g, t]
  }, [])
  return <mesh geometry={geo} receiveShadow><meshStandardMaterial map={snow ? null : map} color={snow ? '#dfe8ec' : '#fff'} roughness={1} /></mesh>
}

function Water() {
  const normals = useTexture('/waternormals.jpg')
  const d = useMemo(() => {
    normals.wrapS = normals.wrapT = THREE.RepeatWrapping
    const river = new THREE.PlaneGeometry(9, 116, 8, 120).rotateX(-Math.PI / 2), p = river.attributes.position
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + riv(p.getZ(i)))
    river.computeVertexNormals()
    normals.repeat.set(2, 24)
    const foam = noiseTex('#000000', '#ffffff', 220, 16); foam.repeat.set(1, 8)
    const fall = noiseTex('#8fc7cf', '#ffffff', 700, 60); fall.repeat.set(2, 1)
    return { river, foam, fall }
  }, [])
  useFrame((_, dt) => { d.foam.offset.y += dt * 0.35; normals.offset.y += dt * 0.5; d.fall.offset.y += dt * 1.2 })
  return <>
    <mesh geometry={d.river} position-y={-0.9}><meshPhysicalMaterial color="#1f8f7e" normalMap={normals} roughness={0.05} metalness={0.35} envMapIntensity={1.6} transparent opacity={0.85} /></mesh>
    <mesh position={[riv(-56), 6.5, -56]}><planeGeometry args={[11, 16]} /><meshBasicMaterial map={d.fall} transparent opacity={0.85} /></mesh>
    <mesh geometry={d.river} position-y={-0.86}><meshBasicMaterial color="#e8fff8" alphaMap={d.foam} transparent opacity={0.45} depthWrite={false} /></mesh>
  </>
}

function Creature({ spec, index, id, onPick }) {
  const { scene, animations } = useGLTF(`/models/${spec.file}.glb`)
  const model = useMemo(() => clone(scene), [scene])
  const scale = useMemo(() => spec.h / new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y, [scene])
  const ref = useRef()
  const { actions, names } = useAnimations(animations, ref)
  const walks = index % 2 === 1 || !spec.clips
  const runs = index === 1 && ['fox', 'visitor', 'researcher'].includes(id)
  useEffect(() => {
    const a = actions[runs ? (id === 'fox' ? 'Run' : id === 'visitor' ? 'Run' : 'run') : spec.clips?.[walks ? 1 : 0]] || actions[names[0]]
    a?.reset().play(); return () => a?.stop()
  }, [actions])
  const seed = index * 7 + spec.file.length * 13
  useFrame(({ clock }) => {
    const r = 8 + rand(seed) * 16, speed = walks ? (spec.fly ? 0.3 : (runs ? 4 : 1.3) / r) : 0
    const a = rand(seed + 1) * 6.283 + clock.elapsedTime * speed
    const x = (id === 'visitor' ? 40 : 0) + Math.cos(a) * (id === 'visitor' ? 0.8 : r), z = Math.sin(a) * r
    ref.current.position.set(x, ground(x, z) + (spec.fly || 0), z)
    // Soldier faces -Z, other models face +Z
    ref.current.rotation.y = -a + (spec.file === 'Soldier' ? Math.PI : 0)
  })
  return <group ref={ref} name={`${id}-${index}`} onClick={e => { e.stopPropagation(); onPick(id) }}><primitive object={model} scale={scale} /></group>
}

// W A S D or arrow keys walk at eye height
function Walk() {
  const { camera, controls } = useThree()
  const keys = useRef(new Set())
  useEffect(() => {
    const set = on => e => { if (e.target.tagName !== 'INPUT') keys.current[on ? 'add' : 'delete'](e.code) }
    const down = set(true), up = set(false)
    addEventListener('keydown', down); addEventListener('keyup', up)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [])
  useFrame((_, dt) => {
    const k = keys.current, has = (a, b) => +(k.has(a) || k.has(b))
    const f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), r = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft')
    if (!controls || !(f || r)) return
    const dir = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    const dist = camera.position.distanceTo(controls.target)
    const move = dir.clone().multiplyScalar(f).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(r)).multiplyScalar(10 * dt)
    camera.position.add(move); camera.position.y = ground(camera.position.x, camera.position.z) + 2.2
    controls.target.copy(camera.position).addScaledVector(dir, Math.min(dist, 4))
  })
  return null
}

function Fall({ count, color, speed, size }) {
  const ref = useRef()
  const pos = useMemo(() => Float32Array.from({ length: count * 3 }, (_, i) => i % 3 === 1 ? rand(i) * 30 : (rand(i) - 0.5) * 90), [count])
  useFrame((_, d) => {
    const p = ref.current.geometry.attributes.position
    for (let i = 0; i < count; i++) p.setY(i, (p.getY(i) - speed * d + 30) % 30)
    p.needsUpdate = true
  })
  return <points ref={ref} key={count} frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry><pointsMaterial color={color} size={size} transparent opacity={0.7} /></points>
}

const TARGET = [16, 2, -10]
const VIEWS = { city: [[5, 30, 40], [45, 4, -5]], temple: [[14, 11, -4], [34, 8, -18]], station: [[15, 10, 18], [35, 8, 6]], beach: [[8, 18, 98], [40, 3, 70]], waterfall: [[0, 7, -26], [0, 6, -56]], river: [[riv(20) + 4, 5, 26], [0, 0, -5]], mountains: [[0, 32, 50], [0, 12, -70]], forest: [[45, 28, 45], [0, 3, 0]] }
function Focus({ focus }) {
  const { scene, camera, controls } = useThree()
  const t = useRef(0)
  useEffect(() => { t.current = focus ? 1.5 : 0 }, [focus])
  useFrame((_, d) => {
    const name = focus?.startsWith('view:') && focus.slice(5), pl = PLACES.find(p => p.key === name)
    const v = name && (VIEWS[name] || pl && [[pl.x - 24, 17, pl.z + 16], [pl.x, 4, pl.z]])
    if (v && controls && t.current > 0) { t.current -= d; camera.position.lerp(new THREE.Vector3(...v[0]), 0.08); controls.target.lerp(new THREE.Vector3(...v[1]), 0.08); controls.update(); return }
    const o = focus && scene.getObjectByName(`${focus}-0`)
    if (!o || !controls || t.current <= 0) return
    t.current -= d
    controls.target.lerp(o.position, 0.08)
    camera.position.lerp(o.position.clone().add(new THREE.Vector3(6, 3, 6)), 0.05)
    controls.update()
  })
  return null
}

// stand in one spot at eye height and turn with the mouse
function LookAround({ on }) {
  const { camera, controls } = useThree()
  useEffect(() => {
    if (!controls) return
    const dir = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    if (on) {
      const { x, z } = controls.target
      camera.position.set(x, ground(x, z) + 2.2, z)
      controls.target.copy(camera.position).addScaledVector(dir, 0.1)
    } else if (camera.position.distanceTo(controls.target) < 1) {
      controls.target.copy(camera.position).addScaledVector(dir, 8)
      camera.position.addScaledVector(dir, -8).y += 5
    }
  }, [on])
  useEffect(() => {
    if (!on || !controls) return
    let base = null
    const move = e => {
      if (e.target.tagName !== 'CANVAS') return
      // one screen width of cursor travel = one full turn
      const turn = -(e.clientX / innerWidth) * Math.PI * 2
      const d = camera.getWorldDirection(new THREE.Vector3())
      base ??= Math.atan2(d.x, d.z) - turn
      const yaw = base + turn, pitch = (0.5 - e.clientY / innerHeight) * 2.2
      controls.target.copy(camera.position).add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(0.1))
      controls.update()
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [on, controls])
  return null
}

// moving the cursor turns the view, no click needed; resting at a side edge keeps turning
function CursorRotate() {
  const { camera, controls, gl } = useThree()
  const s = useRef({ last: null, edge: 0, dx: 0, dy: 0 })
  useEffect(() => {
    const el = gl.domElement
    const move = e => {
      const m = s.current, w = el.clientWidth
      if (m.last && !e.buttons) { m.dx += e.clientX - m.last[0]; m.dy += e.clientY - m.last[1] }
      m.last = [e.clientX, e.clientY]
      m.edge = e.clientX < w * 0.04 ? -1 : e.clientX > w * 0.96 ? 1 : 0
    }
    const leave = () => { s.current.last = null; s.current.edge = 0 }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [gl])
  useFrame((_, dt) => {
    const m = s.current
    if (!controls || !(m.dx || m.dy || m.edge)) return
    const o = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    o.theta -= m.dx / gl.domElement.clientWidth * Math.PI * 2 + m.edge * dt
    o.phi = THREE.MathUtils.clamp(o.phi - m.dy / gl.domElement.clientHeight * 2, Math.max(0.15, controls.minPolarAngle), controls.maxPolarAngle)
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(o))
    m.dx = m.dy = 0
    controls.update()
  })
  return null
}

export default function World({ state, onPick, look }) {
  const { weather, hour, visible, focus } = state
  const night = hour < 5 || hour > 19, dusk = hour === 6 || hour >= 17 && hour <= 18
  const dull = ['rain', 'heavy', 'storm', 'fog', 'cloudy', 'snow'].includes(weather)
  const sun = [Math.cos((hour - 6) / 12 * Math.PI) * 60, Math.sin((hour - 6) / 12 * Math.PI) * 60, 20]
  const bg = night ? '#0b1626' : dusk ? '#d9a262' : dull ? '#6f8290' : '#b9c9a8'
  const sway = ['wind', 'storm'].includes(weather) ? 0.25 : 0.03
  const flash = useRef()
  useFrame(({ clock }) => { flash.current.intensity = weather === 'storm' && clock.elapsedTime % 5 < 0.12 ? 6 : 0 })
  const snow = weather === 'snow'
  return <>
    <color attach="background" args={[bg]} />
    <fog attach="fog" args={[bg, weather === 'fog' ? 5 : 55, weather === 'fog' ? 45 : dull ? 130 : 220]} />
    
    {night && <><Stars count={3000} /><mesh position={[-40, 45, -60]}><sphereGeometry args={[3, 24, 24]} /><meshBasicMaterial color="#e8eeff" fog={false} /></mesh></>}
    <hemisphereLight args={[bg, '#26301c', night ? 0.5 : 1]} />
    <directionalLight position={night ? [-40, 45, -60] : sun} color={night ? '#8fa8ff' : dusk ? '#ffa45c' : '#fff3dc'} intensity={night ? 0.5 : dull ? 0.8 : 2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-40} shadow-camera-right={40} shadow-camera-top={40} shadow-camera-bottom={-40} />
    <ambientLight ref={flash} />
    <Terrain snow={snow} />
    <Water />
    <City night={night} />
    <Places />
    <Walk />
    <Environment resolution={64}><Lightformer intensity={night ? 0.1 : 1.5} color={bg} position={[0, 10, 0]} scale={30} rotation-x={Math.PI / 2} /><Lightformer intensity={night ? 0.2 : 2} color="#ffe2a8" position={[0, 4, -20]} scale={12} /></Environment>
    <Forest sway={sway} snow={snow} />
    {visible.flatMap(id => Array.from({ length: SPECIES[id].n }, (_, i) => <Creature key={id + i} id={id} index={i} spec={SPECIES[id]} onPick={onPick} />))}
    {['rain', 'heavy', 'storm'].includes(weather) && <Fall count={weather === 'rain' ? 3000 : 8000} color="#b8d4ee" speed={25} size={0.09} />}
    {snow && <Fall count={3000} color="#fff" speed={2.5} size={0.18} />}
    <OrbitControls makeDefault target={TARGET} minPolarAngle={look ? 0.3 : 0} maxPolarAngle={look ? 2.8 : 1.52} minDistance={look ? 0.1 : 3} maxDistance={look ? 0.1 : 170} enableZoom={!look} enablePan={!look} enableRotate={!look} />
    <LookAround on={look} />
    <CursorRotate />
    <Focus focus={focus} />
  </>
}
