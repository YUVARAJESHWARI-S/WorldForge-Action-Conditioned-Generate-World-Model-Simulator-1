import { lazy, Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { useStore } from './state/store.js'
import { runtime } from './core/runtime.js'
import { attachInput } from './player/input.js'
import { ENVIRONMENTS } from './environments/index.js'
import { WEATHER } from './lighting/atmosphere.js'
import { QUALITY } from './core/quality.js'
import { MainMenu } from './components/MainMenu.jsx'
import { LoadingScreen } from './components/LoadingScreen.jsx'
import { Hud } from './components/Hud.jsx'
import { PausePanel } from './components/PausePanel.jsx'

// The engine is a separate chunk so that the menu appears at once.
const World = lazy(() => import('./environments/World.jsx').then(m => ({ default: m.World })))

/** Deep links: ?env=city&time=19&weather=rain&quality=ultra (&cam=x,y,z,tx,ty,tz&freeze for stills) */
function readUrl() {
  const p = new URLSearchParams(location.search), s = useStore.getState(), patch = {}
  if (p.has('time') && +p.get('time') >= 0 && +p.get('time') < 24) patch.time = +p.get('time')
  if (WEATHER[p.get('weather')]) patch.weather = p.get('weather')
  s.set(patch)
  if (QUALITY[p.get('quality')]) s.set({ settings: { ...s.settings, quality: p.get('quality') } })
  const cam = p.get('cam')?.split(',').map(Number)
  if (cam?.length === 6 && cam.every(Number.isFinite)) runtime.shot = { p: cam.slice(0, 3), t: cam.slice(3) }
  if (p.has('freeze')) { runtime.freeze = runtime.keepAlive = true }
  if (ENVIRONMENTS.some(e => e.id === p.get('env'))) s.enter(p.get('env'))
}
let started = false

export function App() {
  const phase = useStore(s => s.phase)
  useEffect(() => { if (!started) { started = true; readUrl(); window.worldforge = { store: useStore, runtime } } return attachInput() }, [])
  return <>
    <div className="view">
      <Canvas shadows={{ type: 1 }} dpr={1} camera={{ fov: 70, near: 0.12, far: 5000, position: [0, 2, 0] }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
        <Suspense fallback={null}><World /></Suspense>
      </Canvas>
    </div>
    {phase === 'menu' && <MainMenu />}
    {phase === 'loading' && <LoadingScreen />}
    {(phase === 'playing' || phase === 'paused') && <Hud />}
    {phase === 'paused' && <PausePanel />}
  </>
}
