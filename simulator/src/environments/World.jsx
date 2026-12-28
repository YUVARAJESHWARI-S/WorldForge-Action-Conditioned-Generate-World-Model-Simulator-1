import { useEffect, useState, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ENVIRONMENTS } from './index.js'
import { buildWorld, disposeWorld } from './buildWorld.js'
import { useStore } from '../state/store.js'
import { runtime } from '../core/runtime.js'
import { QUALITY } from '../core/quality.js'
import { setAnisotropy } from '../core/assets.js'
import { updateDetail } from '../kit/Kit.js'
import { updateRocks } from '../vegetation/rocks.js'
import { Terrain } from '../terrain/Terrain.jsx'
import { Water } from '../terrain/Water.jsx'
import { Forest } from '../vegetation/Forest.jsx'
import { Grass } from '../vegetation/Grass.jsx'
import { Lighting } from '../lighting/Lighting.jsx'
import { SkyDome } from '../lighting/SkyDome.jsx'
import { LampPools } from '../lighting/LampPools.jsx'
import { PlayerController } from '../player/PlayerController.jsx'
import { dropHeld } from '../player/interaction.js'
import { CameraRig } from '../camera/CameraRig.jsx'
import { Truck } from '../vehicles/Truck.jsx'
import { PropMeshes } from './parts/moving.jsx'
import { AmbientParticles } from '../particles/AmbientParticles.jsx'
import { DustPuffs } from '../particles/Emitters.jsx'
import { SmokePlume } from '../particles/VolumetricSmoke.jsx'
import { SkidMarks } from '../decals/SkidMarks.jsx'
import { PostFX } from '../postfx/PostFX.jsx'
import { Performance } from '../systems/Performance.jsx'
import { Recorder } from '../ai/Recorder.jsx'

/** Loads, shows and frees one environment at a time. */
export function World() {
  const env = useStore(s => s.env), gl = useThree(s => s.gl)
  const [world, setWorld] = useState(null)

  useEffect(() => {
    if (!env) return
    let alive = true, built = null
    setWorld(null); dropHeld(); runtime.world = null; runtime.target = null
    const report = (label, value) => alive && useStore.setState({ progress: { label, value } })
    ENVIRONMENTS.find(e => e.id === env).load()
      .then(m => buildWorld(m.default, gl, report, () => alive))
      .then(w => { built = w; if (!alive) return disposeWorld(w); runtime.world = w; runtime.snap = true; setWorld(w) })
      .catch(e => { if (alive && e.message !== 'cancelled') { console.error(e); useStore.setState({ error: `This world could not be loaded (${e.message}). Check the browser console, then choose it again.`, phase: 'menu', env: null }) } })
    return () => { alive = false; setWorld(null); setTimeout(() => disposeWorld(built), 50) }
  }, [env, gl])

  return world && <Loaded key={world.def.id} world={world} />
}

function Loaded({ world }) {
  const quality = useStore(s => s.settings.quality), D = world.def.Dynamics
  const frames = useRef(0)
  useEffect(() => { setAnisotropy(QUALITY[quality].anisotropy) }, [quality])
  useFrame(({ camera }) => {
    const d = QUALITY[quality].detail
    updateDetail(world.kitGroup, camera.position, d); updateRocks(world.rockGroup, camera.position, d)
    // reveal once shaders are compiled and the first frames have been drawn
    const settle = runtime.freeze ? 12 : 4
    if (frames.current < settle && ++frames.current === settle) { runtime.snap = false; if (useStore.getState().phase === 'loading') useStore.setState({ phase: 'playing', progress: { label: 'Ready', value: 1 } }) }
  })
  return <>
    <Lighting world={world} />
    <SkyDome />
    <LampPools world={world} />
    <Terrain terrain={world.terrain} />
    <primitive object={world.roadGroup} />
    {world.decalMesh && <primitive object={world.decalMesh} />}
    <primitive object={world.kitGroup} />
    <primitive object={world.rockGroup} />
    <primitive object={world.extra} />
    {world.def.water && <Water world={world} />}
    {world.trees.length > 0 && <Forest world={world} />}
    {world.def.grass && <Grass world={world} />}
    <SkidMarks world={world} />
    <DustPuffs />
    <PropMeshes world={world} />
    <Truck world={world} />
    <D world={world} />
    {world.plumes.map((p, i) => <SmokePlume key={i} {...p} />)}
    <AmbientParticles world={world} />
    <PlayerController world={world} />
    <CameraRig world={world} />
    <PostFX world={world} />
    <Performance />
    <Recorder />
  </>
}
