import { useStore } from '../state/store.js'
import { runtime } from '../core/runtime.js'

/** Raw keyboard and mouse state. `look` accumulates mouse movement until the camera consumes it. */
export const input = { keys: new Set(), look: { x: 0, y: 0 }, presses: new Set(), locked: false, dragging: false }

export const axis = (neg, pos) => (pos.some(k => input.keys.has(k)) ? 1 : 0) - (neg.some(k => input.keys.has(k)) ? 1 : 0)
export const held = k => input.keys.has(k)
/** True once per key press. */
export const pressed = k => input.presses.delete(k)

const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyV', 'KeyH', 'KeyR', 'ShiftLeft'])

export async function lockPointer() {
  const c = document.querySelector('.view canvas')
  try { await c?.requestPointerLock?.() } catch { /* refused (e.g. too soon after ESC): dragging still works */ }
}

export function attachInput() {
  const st = useStore.getState
  const down = e => {
    if (st().phase === 'paused' && e.code === 'Escape' && !e.repeat) { resume(); return }
    if (st().phase !== 'playing') return
    if (e.code === 'Escape') { pause(); return }
    if (GAME_KEYS.has(e.code)) e.preventDefault()
    if (!e.repeat) input.presses.add(e.code)
    input.keys.add(e.code)
  }
  const up = e => input.keys.delete(e.code)
  const clear = () => { input.keys.clear(); input.presses.clear(); input.dragging = false }
  const move = e => {
    if (st().phase !== 'playing' || !(input.locked || input.dragging)) return
    // some browsers emit one huge delta when the pointer is captured
    input.look.x += Math.max(-250, Math.min(250, e.movementX)); input.look.y += Math.max(-250, Math.min(250, e.movementY))
  }
  const mdown = e => { if (st().phase === 'playing' && e.target.tagName === 'CANVAS') { if (!input.locked) { input.dragging = true; lockPointer() } else input.presses.add('Mouse' + e.button) } }
  const mup = () => { input.dragging = false }
  const lock = () => {
    const was = input.locked
    input.locked = !!document.pointerLockElement
    if (was && !input.locked && st().phase === 'playing') pause()       // ESC releases the pointer first
  }
  const blur = () => { clear(); if (st().phase === 'playing' && !runtime.keepAlive) pause() }
  const L = [[window, 'keydown', down], [window, 'keyup', up], [window, 'blur', blur], [document, 'mousemove', move], [document, 'mousedown', mdown], [document, 'mouseup', mup], [document, 'pointerlockchange', lock]]
  L.forEach(([t, e, f]) => t.addEventListener(e, f))
  return () => L.forEach(([t, e, f]) => t.removeEventListener(e, f))
}

export function pause() {
  input.keys.clear(); input.presses.clear()
  useStore.setState({ phase: 'paused' })
  if (document.pointerLockElement) document.exitPointerLock()
}
export function resume() { useStore.setState({ phase: 'playing' }); lockPointer() }
