import { useEffect, useRef } from 'react'
import { useStore } from '../state/store.js'
import { runtime } from '../core/runtime.js'
import { WEATHER } from '../lighting/atmosphere.js'
import { ENVIRONMENTS } from '../environments/index.js'
import { clock } from './controls.jsx'

/** Everything sits at the edges; the centre holds only a dot. H hides it all. */
export function Hud() {
  const s = useStore(), speed = useRef(), needle = useRef()
  useEffect(() => {
    let id
    const tick = () => {
      if (speed.current) speed.current.textContent = Math.round(runtime.speed * 3.6)
      if (needle.current) needle.current.style.transform = `translateX(${(((runtime.yaw * 180 / Math.PI) % 360) + 360) % 360 * 2 - 720}px)`
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [])
  const { fps, scale } = s.stats
  return <>
    {s.notice && <p className="notice" role="status">{s.notice}</p>}
    {s.settings.hud && <div className="hud" aria-hidden={s.phase === 'paused'}>
      <div className="tl"><b>{ENVIRONMENTS.find(e => e.id === s.env).name}</b><span>{clock(s.time)}</span><span>{WEATHER[s.weather].label}</span></div>
      <div className="compass"><div ref={needle}>{Array.from({ length: 49 }, (_, i) => { const a = (((i - 24) * 15) % 360 + 360) % 360; return <i key={i} style={{ left: 720 + (i - 24) * 30 + 120 }}>{{ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? (a % 45 ? '·' : '|')}</i> })}</div></div>
      <div className="tr">{s.recording && <em>Recording</em>}<b className={fps && fps < 30 ? 'slow' : ''}>{fps ? Math.round(fps) : '--'}</b><span>fps</span>{scale < 0.99 && <span>{Math.round(scale * 100)}% res</span>}</div>
      {s.phase === 'playing' && !s.driving && <div className="dot" />}
      {s.phase === 'playing' && s.prompt && <p className="prompt">{s.prompt}</p>}
      {s.driving && <div className="speed"><b ref={speed}>0</b><span>km/h</span></div>}
      {s.phase === 'playing' && <p className="keys">{s.driving ? 'W S  drive   A D  steer   Space  handbrake   R  reset   E  exit' : 'W A S D  move   Space  jump   Shift  sprint   E  interact   Esc  menu'}</p>}
    </div>}
  </>
}
