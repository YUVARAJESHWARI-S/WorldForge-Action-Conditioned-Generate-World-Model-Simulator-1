export const ACTION_DIM = 12
const ENVS = new Set(['industrial', 'nature', 'city', 'desert'])
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const jpeg = s => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,')

/** Returns an error message, or null when the recording is well formed. */
export function sessionError(s) {
  if (!s || typeof s !== 'object') return 'Expected a JSON object'
  if (!ENVS.has(s.env)) return 'Unknown env'
  if (s.generated !== false) return 'Recordings from the renderer must carry generated: false'
  if (!nums(s.size, 2) || !Number.isFinite(s.fps)) return 'size and fps are required'
  if (!Array.isArray(s.frames) || !s.frames.length || s.frames.length > 2000) return 'frames must hold 1 to 2000 entries'
  const i = s.frames.findIndex(f => !jpeg(f?.image) || !nums(f.action, ACTION_DIM) || !nums(f.pose, 5))
  return i < 0 ? null : `Frame ${i} is malformed`
}

export function predictError(b) {
  if (!Array.isArray(b?.frames) || !b.frames.length || b.frames.length > 64 || !b.frames.every(jpeg)) return 'frames must be 1 to 64 JPEG data URLs'
  if (!Array.isArray(b.actions) || b.actions.length !== b.frames.length || !b.actions.every(a => nums(a, ACTION_DIM))) return `actions must match frames, ${ACTION_DIM} numbers each`
  if (!Number.isInteger(b.steps) || b.steps < 1 || b.steps > 50) return 'steps must be 1 to 50'
  return null
}
