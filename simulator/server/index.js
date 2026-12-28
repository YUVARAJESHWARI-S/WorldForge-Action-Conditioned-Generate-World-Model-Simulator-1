import { createApp } from './app.js'

const port = Number(process.env.PORT) || 8787, host = process.env.HOST || '127.0.0.1'
createApp().listen(port, host, err => {
  if (err) { console.error(`WorldForge API could not start: ${err.message}`); process.exit(1) }
  console.log(`WorldForge API and built client: http://localhost:${port}`)
})
