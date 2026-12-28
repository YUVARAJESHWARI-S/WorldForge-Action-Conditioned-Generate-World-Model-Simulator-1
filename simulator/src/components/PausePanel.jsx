import { useEffect, useState } from 'react'
import { useStore } from '../state/store.js'
import { ENVIRONMENTS } from '../environments/index.js'
import { WEATHER } from '../lighting/atmosphere.js'
import { resume } from '../player/input.js'
import { modelStatus } from '../ai/worldModelClient.js'
import { Segmented, Slider, Toggle, clock } from './controls.jsx'
import { thumb } from './MainMenu.jsx'

const AI = {
  offline: 'API server not running. Start it with npm run dev.',
  'no-service': 'Model service not running. See ai/README.md.',
  'no-weights': 'Model service is up, but no trained weights are loaded.',
  ready: 'Trained model loaded and reachable at /api/ai/predict.',
}

/** Docked to the right so that light and weather changes can be judged on the live scene. */
export function PausePanel() {
  const s = useStore(), c = s.settings, put = s.setSetting
  const [ai, setAi] = useState(null), [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => { modelStatus().then(r => setAi(r.state)) }, [])
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  return (
    <aside className="panel" aria-label="Pause menu">
      <button className="primary" autoFocus onClick={resume}>Resume</button>
      <section>
        <h2>World</h2>
        <div className="worlds">{ENVIRONMENTS.map(e => <button key={e.id} aria-pressed={e.id === s.env} onClick={() => (e.id === s.env ? resume() : s.enter(e.id))}><img src={thumb(e.id)} alt="" />{e.name}</button>)}</div>
      </section>
      <section>
        <h2>Sky</h2>
        <Slider label="Time of day" min={0} max={23.95} step={0.05} value={s.time} show={clock} onChange={time => s.set({ time })} />
        <Segmented label="Day length" value={c.dayLength} options={[[0, 'Fixed'], [24, '24 min'], [4, '4 min']]} onChange={dayLength => put({ dayLength })} />
        <Segmented label="Weather" value={s.weather} options={Object.entries(WEATHER).map(([k, w]) => [k, w.label])} onChange={weather => s.set({ weather })} />
      </section>
      <section>
        <h2>Graphics</h2>
        <Segmented label="Preset" value={c.quality} options={[['low', 'Low'], ['medium', 'Medium'], ['ultra', 'Ultra']]} onChange={quality => put({ quality })} />
        <Toggle label="Adaptive resolution" value={c.adaptive} onChange={adaptive => put({ adaptive })} />
        <Toggle label="Motion blur" value={c.motionBlur} onChange={motionBlur => put({ motionBlur })} />
        {c.quality === 'low' && c.motionBlur && <p className="hint">Motion blur starts at the Medium preset.</p>}
        <Toggle label="Depth of field" value={c.dof} onChange={dof => put({ dof })} />
        <Toggle label="Full screen" value={full} onChange={v => (v ? document.documentElement.requestFullscreen() : document.exitFullscreen())} />
      </section>
      <section>
        <h2>Camera</h2>
        <Slider label="Field of view" min={50} max={100} step={1} value={c.fov} show={v => `${v}°`} onChange={fov => put({ fov })} />
        <Slider label="Mouse sensitivity" min={0.2} max={3} step={0.05} value={c.sensitivity} show={v => v.toFixed(2)} onChange={sensitivity => put({ sensitivity })} />
        <Toggle label="Invert vertical look" value={c.invertY} onChange={invertY => put({ invertY })} />
        <Toggle label="Walking motion" value={c.bob} onChange={bob => put({ bob })} />
        <Toggle label="Show HUD" value={c.hud} onChange={hud => put({ hud })} />
      </section>
      <section>
        <h2>World model</h2>
        <p className="hint">You are seeing a conventional 3D render, not AI-generated video. {ai && AI[ai]}</p>
        <button className="secondary" onClick={() => { s.set({ recording: !s.recording }); resume() }}>{s.recording ? 'Stop and save recording' : 'Record frames and actions'}</button>
        <p className="hint">Saves up to 2 minutes of frames with matching control inputs, for training a model later.</p>
      </section>
      <button className="secondary" onClick={() => s.set({ phase: 'menu', env: null, recording: false })}>Leave to main menu</button>
    </aside>
  )
}
