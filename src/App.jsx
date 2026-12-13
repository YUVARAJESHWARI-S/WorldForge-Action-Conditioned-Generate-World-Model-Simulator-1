import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import World from './World.jsx'
import { PLACES } from './places.js'
import { initial, SPECIES } from './commands.js'
import { step } from './worldmodel.js'

function Loading() {
  const { active, progress } = useProgress()
  return active ? <div className="loading">Growing the forest… {progress.toFixed(0)}%</div> : null
}
export default function App() {
  const [state, setState] = useState(initial)
  const [msg, setMsg] = useState('Type a command, or click an animal or person.')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(true)
  const [look, setLook] = useState(false)
  const [picked, pick] = useState(null)
  const [log, setLog] = useState([])
  const send = async action => {
    setLook(false)
    setText(''); setMsg('Predicting…')
    let r
    try { const res = await fetch('/api/act', { method: 'POST', body: JSON.stringify({ state, action }) }); if (!res.ok) throw 0; r = await res.json() }
    catch { r = { ...step(state, action), source: 'local rules' } }
    setState(r.state); setMsg(r.msg); setLog(l => [`${action} → ${r.state.weather}, ${r.state.hour}:00 (${r.source})`, ...l].slice(0, 5))
  }
  return <>
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [2, 34, 62], fov: 55 }}>
      <Suspense fallback={null}><World state={state} onPick={pick} look={look} /></Suspense>
    </Canvas>
    <Loading />
    <button className="look" onClick={() => setLook(!look)}>{look ? 'Stop mouse look' : 'Mouse look 360°'}</button>
    <button className="full" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>Full screen</button>
    {picked && <aside><h2>{picked}</h2><p>{SPECIES[picked].info}</p><button onClick={() => pick(null)}>Close</button></aside>}
    <div className="panel">
      <button className="toggle" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Commands'}</button>
      {open && <>
        <p role="status">{msg}</p>
        {log.slice(0, 2).map((x, i) => <small key={i}>{x}</small>)}
        <select aria-label="Go to place" value="" onChange={e => send('show ' + e.target.value)}>
          <option value="" disabled>Go to a place…</option>
          {['forest', 'river', 'waterfall', 'city', 'temple', 'station', 'beach', ...PLACES.map(p => p.key)].map(k => <option key={k}>{k}</option>)}
        </select>
        <div>{['Show all animals', 'Hide humans', 'Sunny', 'Heavy rain', 'Fog', 'Daytime', 'Night'].map(c => <button key={c} onClick={() => send(c)}>{c}</button>)}</div>
        <input value={text} placeholder="e.g. show mall" aria-label="Command" onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && text && send(text)} />
      </>}
    </div>
  </>
}
