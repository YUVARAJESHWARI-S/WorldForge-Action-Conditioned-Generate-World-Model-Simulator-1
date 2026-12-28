import express, { Router } from 'express'
import { mkdir, readdir, readFile, writeFile, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { sessionError } from '../lib/validate.js'

const ID = /^[a-z]+-\d{8}T\d{6}-[0-9a-f]{8}$/

/** Recorded (frame, action, pose) trajectories, stored as one JSON file each. */
export function sessions(dir) {
  const r = Router()
  r.post('/', express.json({ limit: '80mb' }), async (req, res) => {
    const error = sessionError(req.body)
    if (error) return res.status(400).json({ error })
    const id = `${req.body.env}-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}-${randomUUID().slice(0, 8)}`
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, `${id}.json`), JSON.stringify(req.body))
    res.status(201).json({ id, frames: req.body.frames.length })
  })
  r.get('/', async (_, res) => {
    const files = await readdir(dir).catch(() => [])
    res.json(await Promise.all(files.filter(f => ID.test(f.slice(0, -5))).map(async f => ({ id: f.slice(0, -5), bytes: (await stat(path.join(dir, f))).size }))))
  })
  r.get('/:id', async (req, res) => {
    if (!ID.test(req.params.id)) return res.status(400).json({ error: 'Bad id' })
    const body = await readFile(path.join(dir, `${req.params.id}.json`)).catch(() => null)
    return body ? res.type('json').send(body) : res.status(404).json({ error: 'No such session' })
  })
  return r
}
