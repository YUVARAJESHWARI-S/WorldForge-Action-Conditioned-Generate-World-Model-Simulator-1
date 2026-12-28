import express, { Router } from 'express'
import { predictError } from '../lib/validate.js'

/** Gateway to the Python model service. It never fabricates frames: without a trained model, it says so. */
export function ai(modelUrl) {
  const r = Router()
  const call = (p, o = {}, ms = 2000) => fetch(modelUrl + p, { ...o, signal: AbortSignal.timeout(ms) })
  r.get('/status', async (_, res) => {
    try { const s = await (await call('/health')).json(); res.json({ state: s.weights ? 'ready' : 'no-weights', model: s }) } catch { res.json({ state: 'no-service' }) }
  })
  r.post('/predict', express.json({ limit: '20mb' }), async (req, res) => {
    const error = predictError(req.body)
    if (error) return res.status(400).json({ error })
    try {
      const m = await call('/predict', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req.body) }, 120000)
      res.status(m.status).json(await m.json())
    } catch { res.status(503).json({ error: 'The model service is not running (see ai/README.md)' }) }
  })
  return r
}
