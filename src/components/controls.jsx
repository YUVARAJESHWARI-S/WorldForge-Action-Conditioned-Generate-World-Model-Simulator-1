import { useId } from 'react'

export function Segmented({ label, value, options, onChange }) {
  return (
    <div className="field" role="radiogroup" aria-label={label}>
      <span className="label">{label}</span>
      <div className="seg">{options.map(([v, t]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
    </div>
  )
}

export function Slider({ label, value, min, max, step, onChange, show = v => v }) {
  const id = useId()
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}<output>{show(value)}</output></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ '--v': `${(value - min) / (max - min) * 100}%` }} onChange={e => onChange(+e.target.value)} />
    </div>
  )
}

export function Toggle({ label, value, onChange }) {
  return <button className="toggle" role="switch" aria-checked={value} onClick={() => onChange(!value)}><span>{label}</span><i /></button>
}
export const clock = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`
