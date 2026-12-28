import express from 'express'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sessions } from './routes/sessions.js'
import { ai } from './routes/ai.js'
import { stream } from './routes/stream.js'

const dist = fileURLToPath(new URL('../dist', import.meta.url))

/** options: dataDir (recordings), modelUrl (Python service) */
export function createApp({ dataDir = fileURLToPath(new URL('../data/sessions', import.meta.url)), modelUrl = process.env.MODEL_URL || 'http://127.0.0.1:8900' } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.get('/api/health', (_, res) => res.json({ ok: true, renderer: 'webgl', generated: false }))
  app.use('/api/sessions', sessions(dataDir))
  app.use('/api/ai', ai(modelUrl))
  app.use('/api/stream', stream())
  app.use('/api', (_, res) => res.status(404).json({ error: 'No such endpoint' }))
  if (existsSync(dist)) app.use(express.static(dist, { maxAge: '1h' }))
  else app.get('/', (_, res) => res.type('text').send('The client has not been built. Run: npm run build'))
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' }))
  return app
}
