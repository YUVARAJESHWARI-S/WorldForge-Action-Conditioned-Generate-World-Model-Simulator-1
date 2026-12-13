import { run, SPECIES } from './commands.js'
import { PLACES } from './places.js'
const VIEWS = ['forest', 'river', 'waterfall', 'city', 'temple', 'station', 'beach', ...PLACES.map(p => p.key)]
const BIRDS = ['parrot', 'flamingo', 'stork']
// state(t) + action -> state(t+1)
export function step(state, action) {
  const m = action.toLowerCase().match(/wait (\d+) hours?/)
  if (m) { const hour = (state.hour + +m[1]) % 24; return { state: { ...state, hour }, msg: `Time passed. It is now ${hour}:00.` } }
  const r = run(action, state)
  if (['storm', 'heavy'].includes(r.state.weather) && r.state.weather !== state.weather)
    return { state: { ...r.state, visible: r.state.visible.filter(k => !BIRDS.includes(k)) }, msg: r.msg + ' Birds take shelter.' }
  return r
}
export const PROMPT = `You are the transition model of a forest simulator. Given the state and the user's action, predict the next state.
Reply with JSON only: {"weather":"sunny|rain|heavy|storm|snow|fog|wind|cloudy","hour":0-23,"visible":[ids],"focus":place or null,"msg":"one sentence on what happens, in the user's language"}.
Places the camera can visit: ${VIEWS.join(', ')}. Set focus when the user wants or needs one (ill -> hospital).
Valid ids: ${Object.keys(SPECIES).join(', ')}. Change only what the action causes. Example: a storm makes birds shelter.`
export function validate(o, prev) {
  const ok = ['sunny', 'rain', 'heavy', 'storm', 'snow', 'fog', 'wind', 'cloudy'].includes(o.weather) && o.hour >= 0 && o.hour < 24 && Array.isArray(o.visible)
  if (!ok) throw new Error('invalid model output')
  return { state: { ...prev, weather: o.weather, hour: o.hour, visible: o.visible.filter(k => k in SPECIES), focus: VIEWS.includes(o.focus) ? 'view:' + o.focus : null }, msg: String(o.msg) }
}
export async function llmStep(state, action, key, model = 'claude-haiku-5-5') {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 1000, system: PROMPT, messages: [{ role: 'user', content: JSON.stringify({ state, action }) }] }),
  })
  if (!res.ok) throw new Error('API ' + res.status)
  const text = (await res.json()).content.map(c => c.text || '').join('')
  return validate(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), state)
}
