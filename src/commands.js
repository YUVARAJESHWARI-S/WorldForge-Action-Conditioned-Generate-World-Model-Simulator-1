import { findPlace } from './places.js'
// file = model in public/models. Add a .glb and an entry to add a species.
export const SPECIES = {
  fox: { file: 'Fox', h: 1.4, n: 4, clips: ['Survey', 'Walk'], info: 'Omnivore, forest edge' },
  horse: { file: 'Horse', h: 2.2, n: 3, info: 'Grazer, open meadow' },
  parrot: { file: 'Parrot', h: 0.8, n: 5, fly: 7, info: 'Bird, canopy' },
  flamingo: { file: 'Flamingo', h: 1.4, n: 4, fly: 9, info: 'Bird, wetlands' },
  stork: { file: 'Stork', h: 1.6, n: 3, fly: 12, info: 'Bird, wetlands' },
  researcher: { file: 'Xbot', h: 1.8, n: 2, human: true, clips: ['idle', 'walk'], info: 'Forest researcher' },
  visitor: { file: 'Soldier', h: 1.8, n: 3, human: true, clips: ['Idle', 'Walk'], info: 'Visitor' },
}
const all = Object.keys(SPECIES)
const animals = all.filter(k => !SPECIES[k].human)
const groups = { animal: animals, bird: ['parrot', 'flamingo', 'stork'], human: ['researcher', 'visitor'] }
const WEATHER = [[/thunder|storm/, 'storm'], [/heavy rain/, 'heavy'], [/stop (the )?(rain|snow)|sunny|clear/, 'sunny'], [/rain/, 'rain'], [/snow/, 'snow'], [/fog|mist/, 'fog'], [/wind/, 'wind'], [/cloud/, 'cloudy']]
const TIME = [[/midnight/, 0], [/sunrise/, 6], [/sunset/, 18], [/evening/, 17.5], [/night/, 22], [/day|noon|morning/, 12]]

export function run(text, state) {
  const t = text.toLowerCase().trim()
  const pl = /(show|view|go to)/.test(t) && findPlace(t)
  if (pl) return { state: { ...state, focus: 'view:' + pl.key }, msg: `Camera moved to the ${pl.key}.` }
  const v = t.match(/(?:show|view|go to).*(waterfall|river|mountains?|forest|city|chennai|temple|station|beach)/)
  if (v) { const n = v[1].replace(/^mountain$/, 'mountains').replace('chennai', 'city'); return { state: { ...state, focus: 'view:' + n }, msg: `Camera moved to the ${n}.` } }
  const w = WEATHER.find(([r]) => r.test(t))
  if (w) return { state: { ...state, weather: w[1] }, msg: `Weather set to ${w[1]}.` }
  const h = TIME.find(([r]) => r.test(t))
  if (h) return { state: { ...state, hour: h[1] }, msg: `Time set to ${h[1]}:00.` }
  const words = t.split(/\W+/).map(x => x.replace(/(es|s)$/, m => (x === 'horses' ? 'e' : '')))
  let ids = all.filter(k => words.includes(k))
  for (const g in groups) if (words.includes(g)) ids = groups[g]
  if (/\b(show|find|hide)\b/.test(t) && ids.length) {
    const hide = /\bhide\b/.test(t)
    const visible = hide ? state.visible.filter(k => !ids.includes(k)) : [...new Set([...state.visible, ...ids])]
    return { state: { ...state, visible, focus: hide ? null : ids[0] }, msg: `${hide ? 'Hid' : 'Showing'} ${ids.join(', ')}.` }
  }
  return { state, msg: 'Not available. Try "show fox", "hide humans", "make it rainy" or "sunset".' }
}
export const initial = { weather: 'sunny', hour: 12, visible: all, focus: null }
