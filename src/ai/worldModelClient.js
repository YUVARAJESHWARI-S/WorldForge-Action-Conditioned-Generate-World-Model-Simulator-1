import { ACTION_DIM } from './actionVector.js'

const json = async (url, opt) => {
  const r = await fetch(url, opt)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { status: r.status })
  return body
}

/** 'offline' (no server), 'no-service', 'no-weights' or 'ready'. */
export async function modelStatus() {
  try { return await json('/api/ai/status') } catch { return { state: 'offline' } }
}

/** Send recent frames and actions; receive the next predicted frames. Fails unless a trained model is loaded. */
export function predict({ frames, actions, steps = 8 }) {
  if (frames.length !== actions.length || actions.some(a => a.length !== ACTION_DIM)) return Promise.reject(new Error('frames and actions must align'))
  return json('/api/ai/predict', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ frames, actions, steps }) })
}

/** Store a recording on the local server, or download it when no server is running. */
export async function saveSession(session) {
  const body = JSON.stringify(session)
  try {
    const r = await json('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    return `Saved ${session.frames.length} frames to data/sessions/${r.id}.json`
  } catch {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = `worldforge-${session.env}-${session.frames.length}f.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    return `Server not running: downloaded ${session.frames.length} frames instead`
  }
}
