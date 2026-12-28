import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createApp } from '../server/app.js'

const frame = { image: 'data:image/jpeg;base64,AAAA', action: Array(12).fill(0), pose: [0, 0, 0, 0, 0] }
const session = { env: 'city', generated: false, size: [256, 144], fps: 8, frames: [frame, frame] }

test('API', async t => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'wf-'))
  const srv = createApp({ dataDir, modelUrl: 'http://127.0.0.1:9' }).listen(0)
  await new Promise(r => srv.once('listening', r))
  const base = `http://127.0.0.1:${srv.address().port}/api`
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
  t.after(async () => { srv.close(); srv.closeAllConnections(); await rm(dataDir, { recursive: true }) })

  await t.test('stores and returns a session', async () => {
    const r = await post('/sessions', session); assert.equal(r.status, 201)
    const { id } = await r.json()
    assert.equal((await (await fetch(`${base}/sessions`)).json())[0].id, id)
    assert.deepEqual(await (await fetch(`${base}/sessions/${id}`)).json(), session)
  })
  await t.test('rejects bad input', async () => {
    assert.equal((await post('/sessions', { ...session, env: '../x' })).status, 400)
    assert.equal((await post('/sessions', { ...session, generated: true })).status, 400)
    assert.equal((await post('/sessions', { ...session, frames: [{ ...frame, action: [1] }] })).status, 400)
    assert.equal((await fetch(`${base}/sessions/..%2F..%2Fpackage`)).status, 400)
    assert.equal((await post('/ai/predict', { frames: [frame.image], actions: [], steps: 4 })).status, 400)
  })
  await t.test('is honest when no model is running', async () => {
    assert.deepEqual(await (await fetch(`${base}/ai/status`)).json(), { state: 'no-service' })
    assert.equal((await post('/ai/predict', { frames: [frame.image], actions: [frame.action], steps: 4 })).status, 503)
    assert.equal((await post('/stream/offer', {})).status, 501)
  })
})
