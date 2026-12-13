import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import World from './World.jsx'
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
  const [picked, pick] = useState(null)
  const [log, setLog] = useState([])
  const send = async action => {
    setText(''); setMsg('Predicting…')
    let r
    try { const res = await fetch('/api/act', { method: 'POST', body: JSON.stringify({ state, action }) }); if (!res.ok) throw 0; r = await res.json() }
    catch { r = { ...step(state, action), source: 'local rules' } }
    setState(r.state); setMsg(r.msg); setLog(l => [`${action} → ${r.state.weather}, ${r.state.hour}:00 (${r.source})`, ...l].slice(0, 5))
  }
  return <>
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [2, 34, 62], fov: 55 }}>
      <Suspense fallback={null}><World state={state} onPick={pick} /></Suspense>
    </Canvas>
    <Loading />
    <button className="full" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>Full screen</button>
    {picked && <aside><h2>{picked}</h2><p>{SPECIES[picked].info}</p><button onClick={() => pick(null)}>Close</button></aside>}
    <div className="panel">
      <p role="status">{msg}</p>
      {log.map((x, i) => <small key={i} style={{ display: 'block', opacity: 0.7 }}>{x}</small>)}
      <div>{['Show all animals', 'Show waterfall', 'Show river', 'Show city', 'Show temple', 'Hide humans', 'Sunny', 'Heavy rain', 'Snow', 'Fog', 'Daytime', 'Sunset', 'Night'].map(c => <button key={c} onClick={() => send(c)}>{c}</button>)}</div>
      <input value={text} placeholder="e.g. show fox" aria-label="Command" onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && text && send(text)} />
    </div>
  </>
}
