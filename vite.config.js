import { loadEnv } from 'vite'
import { llmStep, step } from './src/worldmodel.js'
export default ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const api = server => { server.middlewares.use('/api/act', (req, res) => {
    let body = ''
    req.on('data', d => { body += d; if (body.length > 5000) req.destroy() })
    req.on('end', async () => {
      try {
        const { state, action } = JSON.parse(body)
        let out
        try { if (!env.ANTHROPIC_API_KEY || /waterfall|river|mountain|forest|city|chennai|temple|station|beach/i.test(action)) throw 0; out = { ...await llmStep(state, action, env.ANTHROPIC_API_KEY, env.MODEL || undefined), source: 'LLM' } }
        catch { out = { ...step(state, action), source: 'local rules' } }
        res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out))
      } catch { res.statusCode = 400; res.end('bad request') }
    })
  })
  }
  return { esbuild: { jsx: 'automatic' }, plugins: [{ name: 'api', configureServer: api, configurePreviewServer: api }] }
}
