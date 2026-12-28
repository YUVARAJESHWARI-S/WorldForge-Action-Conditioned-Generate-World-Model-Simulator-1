import { useState } from 'react'
import { ENVIRONMENTS } from '../environments/index.js'
import { useStore } from '../state/store.js'
import { Segmented } from './controls.jsx'

export const thumb = id => `${import.meta.env.BASE_URL}assets/worlds/${id}.webp`

export function MainMenu() {
  const [hot, setHot] = useState(ENVIRONMENTS[0].id)
  const { enter, setSetting } = useStore.getState(), quality = useStore(s => s.settings.quality), error = useStore(s => s.error)
  return (
    <main className="menu">
      {ENVIRONMENTS.map(e => <img key={e.id} className={`menu-bg ${hot === e.id ? 'on' : ''}`} src={thumb(e.id)} alt="" />)}
      <header>
        <h1>WorldForge</h1>
        <p>Walk, drive and change the weather in four open worlds.</p>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <nav aria-label="Choose a world">
        {ENVIRONMENTS.map(e => (
          <button key={e.id} className="world" onMouseEnter={() => setHot(e.id)} onFocus={() => setHot(e.id)} onClick={() => enter(e.id)}>
            <strong>{e.name}</strong><span>{e.place}</span>
          </button>
        ))}
      </nav>
      <footer>
        <Segmented label="Graphics" value={quality} options={[['low', 'Low'], ['medium', 'Medium'], ['ultra', 'Ultra']]} onChange={v => setSetting({ quality: v })} />
        <p>These images are real-time captures from the simulator. Everything is drawn by a conventional WebGL renderer; no frame is AI-generated.</p>
      </footer>
    </main>
  )
}
