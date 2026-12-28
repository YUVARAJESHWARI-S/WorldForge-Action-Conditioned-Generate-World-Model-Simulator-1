import { useStore } from '../state/store.js'
import { ENVIRONMENTS } from '../environments/index.js'
import { thumb } from './MainMenu.jsx'

export function LoadingScreen() {
  const { label, value } = useStore(s => s.progress), env = ENVIRONMENTS.find(e => e.id === useStore.getState().env)
  return (
    <div className="loading">
      <img src={thumb(env.id)} alt="" />
      <div>
        <h2>{env.name}</h2>
        <div className="bar" role="progressbar" aria-label="Loading" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${value})` }} /></div>
        <p role="status">{label}</p>
      </div>
    </div>
  )
}
