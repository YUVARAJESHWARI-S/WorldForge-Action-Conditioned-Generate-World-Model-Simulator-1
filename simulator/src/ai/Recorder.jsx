import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'
import { ACTION_LAYOUT } from './actionVector.js'
import { saveSession } from './worldModelClient.js'

const W = 256, H = 144, RATE = 8, MAX = RATE * 120

/**
 * Records (frame, action, pose) triples: the data an action-conditioned world model trains on.
 * Frames are what the renderer drew, so sessions are labelled as rendered, not generated.
 */
export function Recorder() {
  const gl = useThree(s => s.gl)
  const r = useMemo(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return { c, x: c.getContext('2d'), t: 0, frames: null } }, [])
  useFrame((_, dt) => {
    const st = useStore.getState()
    if (st.recording && !r.frames) { r.frames = []; r.t = 0 }
    if (!st.recording && r.frames) {
      const frames = r.frames; r.frames = null
      if (frames.length) saveSession({ source: 'worldforge-renderer', generated: false, env: st.env, weather: st.weather, hour: st.time, fps: RATE, size: [W, H], actionLayout: ACTION_LAYOUT, frames }).then(st.notify)
      return
    }
    if (!r.frames || st.phase !== 'playing' || (r.t -= dt) > 0) return
    r.t += 1 / RATE; if (r.t < 0) r.t = 0
    r.x.drawImage(gl.domElement, 0, 0, W, H)
    r.frames.push({ image: r.c.toDataURL('image/jpeg', 0.8), action: runtime.action, pose: [...runtime.pos.toArray(), runtime.yaw, runtime.pitch].map(v => +v.toFixed(4)) })
    if (r.frames.length >= MAX) useStore.setState({ recording: false })
  }, 2)
  return null
}
