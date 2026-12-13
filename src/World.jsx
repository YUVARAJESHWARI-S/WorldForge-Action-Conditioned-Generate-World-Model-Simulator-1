import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useAnimations, Sky, Stars, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { SPECIES } from './commands.js'

const rand = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x) }
export const ground = (x, z) => Math.sin(x * 0.07) * Math.cos(z * 0.06) * 2 + Math.max(0, Math.hypot(x, z) - 55) * 0.45

function Terrain({ snow }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(220, 220, 150, 150).rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)))
    g.computeVertexNormals(); return g
  }, [])
  return <mesh geometry={geo} receiveShadow><meshStandardMaterial color={snow ? '#dfe8ec' : '#3f5a27'} roughness={1} /></mesh>
}

function Scatter({ count, geo, color, y, size, seed, sway = 0 }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      const a = rand(i + seed) * 6.283, r = 14 + Math.sqrt(rand(i + seed + 999)) * 80
      const x = Math.cos(a) * r, z = Math.sin(a) * r, s = size * (0.6 + rand(i + 5) * 0.8)
      o.position.set(x, ground(x, z) + y * s, z); o.scale.setScalar(s); o.rotation.y = a; o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    }
    ref.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(({ clock }) => { ref.current.position.x = Math.sin(clock.elapsedTime * 2) * sway })
  return <instancedMesh ref={ref} args={[null, null, count]} castShadow frustumCulled={false}>{geo}<meshStandardMaterial color={color} roughness={0.9} flatShading /></instancedMesh>
}

function Creature({ spec, index, id, onPick }) {
  const { scene, animations } = useGLTF(`/models/${spec.file}.glb`)
  const model = useMemo(() => clone(scene), [scene])
  const scale = useMemo(() => spec.h / new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y, [scene])
  const ref = useRef()
  const { actions, names } = useAnimations(animations, ref)
  const walks = index % 2 === 1 || !spec.clips
  useEffect(() => {
    const a = actions[spec.clips?.[walks ? 1 : 0]] || actions[names[0]]
    a?.reset().play(); return () => a?.stop()
  }, [actions])
  const seed = index * 7 + spec.file.length * 13
  useFrame(({ clock }) => {
    const r = 8 + rand(seed) * 16, speed = walks ? (spec.fly ? 0.3 : 1.3 / r) : 0
    const a = rand(seed + 1) * 6.283 + clock.elapsedTime * speed
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    ref.current.position.set(x, ground(x, z) + (spec.fly || 0), z)
    // Soldier faces -Z, other models face +Z
    ref.current.rotation.y = -a + (spec.file === 'Soldier' ? Math.PI : 0)
  })
  return <group ref={ref} name={`${id}-${index}`} onClick={e => { e.stopPropagation(); onPick(id) }}><primitive object={model} scale={scale} /></group>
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

function Focus({ focus }) {
  const { scene, camera, controls } = useThree()
  const t = useRef(0)
  useEffect(() => { t.current = focus ? 1.5 : 0 }, [focus])
  useFrame((_, d) => {
    const o = focus && scene.getObjectByName(`${focus}-0`)
    if (!o || !controls || t.current <= 0) return
    t.current -= d
    controls.target.lerp(o.position, 0.08)
    camera.position.lerp(o.position.clone().add(new THREE.Vector3(6, 3, 6)), 0.05)
    controls.update()
  })
  return null
}

export default function World({ state, onPick }) {
  const { weather, hour, visible, focus } = state
  const night = hour < 5 || hour > 19, dusk = hour === 6 || hour >= 17 && hour <= 18
  const dull = ['rain', 'heavy', 'storm', 'fog', 'cloudy', 'snow'].includes(weather)
  const sun = [Math.cos((hour - 6) / 12 * Math.PI) * 60, Math.sin((hour - 6) / 12 * Math.PI) * 60, 20]
  const bg = night ? '#07101f' : dusk ? '#c9825a' : dull ? '#8997a0' : '#a9cfe3'
  const sway = ['wind', 'storm'].includes(weather) ? 0.25 : 0.03
  const flash = useRef()
  useFrame(({ clock }) => { flash.current.intensity = weather === 'storm' && clock.elapsedTime % 5 < 0.12 ? 6 : 0 })
  const snow = weather === 'snow'
  return <>
    <color attach="background" args={[bg]} />
    <fog attach="fog" args={[bg, weather === 'fog' ? 5 : 35, weather === 'fog' ? 45 : dull ? 100 : 170]} />
    {!night && !dull && <Sky sunPosition={sun} />}
    {night && <><Stars count={3000} /><mesh position={[-40, 45, -60]}><sphereGeometry args={[3, 24, 24]} /><meshBasicMaterial color="#e8eeff" fog={false} /></mesh></>}
    <hemisphereLight args={[bg, '#26301c', night ? 0.5 : 1]} />
    <directionalLight position={night ? [-40, 45, -60] : sun} color={night ? '#8fa8ff' : dusk ? '#ffa45c' : '#fff3dc'} intensity={night ? 0.5 : dull ? 0.8 : 2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-40} shadow-camera-right={40} shadow-camera-top={40} shadow-camera-bottom={-40} />
    <ambientLight ref={flash} />
    <Terrain snow={snow} />
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.7, 0]}><circleGeometry args={[60, 64]} /><meshStandardMaterial color="#2c6c7c" metalness={0.6} roughness={weather.match(/rain|heavy|storm/) ? 0.6 : 0.1} transparent opacity={0.85} /></mesh>
    <Scatter count={700} seed={1} y={1} size={1.2} color="#5a4030" geo={<cylinderGeometry args={[0.18, 0.3, 2.4, 7]} />} />
    <Scatter count={700} seed={1} y={3.6} size={1.2} sway={sway} color={snow ? '#b9cdc4' : '#1f4d2b'} geo={<coneGeometry args={[1.5, 4, 9]} />} />
    <Scatter count={4000} seed={50} y={0.3} size={0.7} sway={sway} color={snow ? '#cfdad5' : '#668a35'} geo={<coneGeometry args={[0.12, 0.8, 3]} />} />
    <Scatter count={150} seed={300} y={0.2} size={0.9} color="#6d7370" geo={<dodecahedronGeometry args={[0.8]} />} />
    {visible.flatMap(id => Array.from({ length: SPECIES[id].n }, (_, i) => <Creature key={id + i} id={id} index={i} spec={SPECIES[id]} onPick={onPick} />))}
    {['rain', 'heavy', 'storm'].includes(weather) && <Fall count={weather === 'rain' ? 3000 : 8000} color="#b8d4ee" speed={25} size={0.09} />}
    {snow && <Fall count={3000} color="#fff" speed={2.5} size={0.18} />}
    <OrbitControls makeDefault maxPolarAngle={1.52} minDistance={3} maxDistance={90} />
    <Focus focus={focus} />
  </>
}
