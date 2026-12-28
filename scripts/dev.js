// Starts the web client and the API together; Ctrl+C stops both.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const run = args => spawn(process.execPath, args, { cwd: root, stdio: 'inherit' })
const kids = [run(['--watch', 'server/index.js']), run(['node_modules/vite/bin/vite.js', '--open'])]
const stop = () => { kids.forEach(k => k.kill()); process.exit() }
kids.forEach(k => k.on('exit', stop))
process.on('SIGINT', stop); process.on('SIGTERM', stop)
