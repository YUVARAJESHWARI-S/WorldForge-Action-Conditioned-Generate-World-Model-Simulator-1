import { useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../state/store.js'
import { runtime } from '../core/runtime.js'
import { QUALITY } from '../core/quality.js'

/**
 * Measures frame time and, when adaptive resolution is on, trades render resolution for speed:
 * below 40 fps it steps down, above 56 fps it steps back up. Steps are rare to avoid flicker.
 */
export function Performance() {
  const { gl, setDpr } = useThree()
  const quality = useStore(s => s.settings.quality), adaptive = useStore(s => s.settings.adaptive)
  const s = useRef({ t: 0, n: 0, hold: 2, scale: 1 })
  const apply = scale => { s.current.scale = scale; setDpr(Math.min(window.devicePixelRatio, QUALITY[quality].dpr) * scale) }
  useEffect(() => { s.current.hold = 3; apply(1) }, [quality, adaptive]) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    if (runtime.capture) { const f = runtime.capture; runtime.capture = null; f(gl.domElement) }      // used by tools/capture.py
    const c = s.current; c.t += dt; c.n++
    if (c.t < 0.5) return
    const fps = c.n / c.t; c.t = c.n = 0; runtime.fps = fps
    useStore.setState({ stats: { fps, ms: 1000 / fps, calls: gl.info.render.calls, tris: gl.info.render.triangles, scale: c.scale } })
    if (!adaptive || document.hidden || useStore.getState().phase !== 'playing' || (c.hold -= 0.5) > 0) return
    if (fps < 40 && c.scale > 0.5) { apply(Math.max(0.5, c.scale * 0.85)); c.hold = 1.5 } else if (fps > 56 && c.scale < 1) { apply(Math.min(1, c.scale * 1.1)); c.hold = 5 }
  }, 3)
  return null
}
