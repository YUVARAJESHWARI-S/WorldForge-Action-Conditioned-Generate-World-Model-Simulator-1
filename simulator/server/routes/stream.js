import { Router } from 'express'

/**
 * WebRTC signalling contract for a future neural renderer.
 *   request  { type: 'offer', sdp }   response { type: 'answer', sdp }
 * The answering peer would be a GPU process that sends video and reads the "actions" data
 * channel (Float32Array[12] per message, see src/ai/webrtcStream.js).
 */
export function stream() {
  const r = Router()
  r.post('/offer', (_, res) => res.status(501).json({ error: 'Streaming needs a trained model service; only the interface exists today' }))
  return r
}
