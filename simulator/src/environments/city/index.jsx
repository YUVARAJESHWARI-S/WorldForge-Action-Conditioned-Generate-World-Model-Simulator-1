import { mulberry, Noise, smoothstep } from '../../core/noise.js'
import { streetLamp, towerCrane, COLORS as C } from '../parts/industrial.js'
import { switchBox } from '../parts/moving.jsx'
import { Traffic } from './Traffic.jsx'
import { P, ROAD_W, SIDE, LINES, BLOCKS } from './grid.js'

const N = new Noise(88)
const PARK = b => b[0] === 0 && b[1] === 0
/** The four raised lawns of the central park. */
const lawn = (x, z, e = 0) => Math.abs(x) > 7 + e && Math.abs(x) < 24 - e && Math.abs(z) > 7 + e && Math.abs(z) < 24 - e

function height(x, z) {
  const r = Math.max(Math.abs(x), Math.abs(z))
  if (r < 30) return lawn(x, z) ? 0.5 + N.fbm(x * 0.12, z * 0.12, 2) * 0.12 : -0.02
  return N.ridged(x * 0.0012 + 2, z * 0.0012, 5) ** 1.4 * 260 * smoothstep(620, 1700, r) + N.fbm(x * 0.05, z * 0.05, 2) * 0.008 - 0.02
}

const def = {
  id: 'city', seed: 47, hdri: 'day_city', spawn: [P / 2 - 11, 34, 0.02], truck: [P / 2 - 6.3, 24, 0], truckColor: 0x22262b, lampsNeedPower: true,
  dust: [0.42, 0.40, 0.37], ibl: 1.45, exposure: 1.18, nightGlow: [0.030, 0.026, 0.028], wind: [0.7, 0.7], fog: { density: 0.0019, base: 0, falloff: 0.006, uniform: 0.35 },
  ground: { layers: ['asphalt', 'grass', 'rock'], scale: [3.6, 4, 12], tint: [[1.95, 1.88, 1.78], [0.62, 0.78, 0.5], [0.8, 0.85, 0.8]], slope: [0.2, 0.4], puddles: 1 },
  grade: { shadows: [-0.014, 0.0, 0.018], highs: [0.018, 0.006, -0.012], contrast: 0.26, saturation: 1.0 },
  grass: { density: 0.75, height: 0.2, root: [0.04, 0.06, 0.02], tip: [0.17, 0.27, 0.07], dry: [0.26, 0.30, 0.11] },
  particles: { motes: 0.35, leaves: true },
  height, surface: () => 0,
  mask: (x, z) => [lawn(x, z, -1) || Math.max(Math.abs(x), Math.abs(z)) > 560 ? 1 : 0, lawn(x, z, 0.4) ? 0.95 : 0],
  trees: w => ({ ash: w.streetTrees, oak: w.parkTrees }),
  build,
  Dynamics: ({ world }) => <Traffic world={world} />,
}

const GLASS = [0x9fb8c4, 0x7f9aa8, 0xb8c2c0, 0x8aa39c, 0xa99a86, 0x6f8494, 0xc6c9c6]
const STONE = [0xcfc6b4, 0xb4aca0, 0xd8d4ca, 0xa08c78, 0x9aa0a2]
const SIGNS = [[2.4, 0.4, 0.2], [0.25, 1.4, 2.2], [2.2, 1.5, 0.35], [0.4, 2.0, 0.9], [2.0, 2.0, 1.9], [1.8, 0.4, 1.4]]

function tower(k, r, w, d, h, x, z, fine) {
  const pick = a => a[(r() * a.length) | 0], y = 0.16, cg = pick(GLASS), base = 5.2, setbacks = h > 90 ? 2 : h > 50 && r() > 0.4 ? 1 : 0
  k.at(x, y, z, 0, q => {
    q.solid(0, 0, 0, w, h, d)
    // street level: shopfronts, columns and canopy
    q.box('glass', 0, 0, 0, w - 1.2, base - 0.7, d - 1.2); q.box('concrete', 0, base - 0.9, 0, w + 0.3, 0.95, d + 0.3, { color: pick(STONE) })
    if (fine) {
      const col = pick(STONE)
      for (const [L, D, ry] of [[w, d, 0], [d, w, Math.PI / 2]]) for (const s of [0, Math.PI]) q.at(0, 0, 0, ry + s, e => {
        const n = Math.max(2, Math.round(L / 5.5)); for (let i = 0; i <= n; i++) e.box('concrete', -L / 2 + 0.3 + i * (L - 0.6) / n, 0, D / 2 - 0.3, 0.62, base - 0.8, 0.62, { color: col })
        for (let i = 0; i < n; i++) { const X = -L / 2 + 0.3 + (i + 0.5) * (L - 0.6) / n, W = (L - 0.6) / n - 0.7; for (const f of [-0.25, 0.25]) e.box('paint', X + f * W, 0, D / 2 - 0.56, 0.06, base - 0.9, 0.08, { color: C.dark, d: 1 }); e.box('paint', X, 3.2, D / 2 - 0.56, W, 0.08, 0.08, { color: C.dark, d: 1 }); if (r() > 0.45) { const c = pick(SIGNS); e.box('paint', X, 3.32, D / 2 - 0.2, W * 0.94, 0.66, 0.2, { color: 0x15181a }); e.box('light', X - W * 0.12, 3.5, D / 2 - 0.09, W * 0.45, 0.24, 0.03, { color: c, d: 1 }); if (r() > 0.4) e.box('paint', X, 3.0, D / 2 + 0.45, W * 0.96, 0.05, 1.3, { rx: 0.16, color: pick([0x7a2c22, 0x24404e, 0x3f4f3a, 0x2a2a2c]) }) } else e.box('light', X, base - 1.15, D / 2 - 1.3, W * 0.6, 0.05, 0.3, { color: [1, 0.82, 0.6], d: 1 }) }
      })
    }
    let W = w, D = d, Y = base, left = h - base
    for (let i = 0; i <= setbacks; i++) {
      const H = i === setbacks ? left : left * (0.45 + r() * 0.15); q.box('facade', 0, Y, 0, W, H, D, { color: cg }); q.box('concrete', 0, Y + H - 0.1, 0, W + 0.36, 1.1, D + 0.36, { color: 0xb8b6b0 }); Y += H; left -= H
      if (i < setbacks) { W *= 0.74 + r() * 0.12; D *= 0.74 + r() * 0.12 }
    }
    // roof plant
    q.box('corrugated', (r() - 0.5) * W * 0.3, Y + 0.4, (r() - 0.5) * D * 0.3, W * 0.4, 3.6, D * 0.36, { color: 0x9a9d9c }); for (let i = 0; i < 3; i++) { const X = (r() - 0.5) * W * 0.7, Z = (r() - 0.5) * D * 0.7; q.box('steel', X, Y + 0.9, Z, 2.4, 1.7, 1.8); q.cyl('paint', X, Y + 2.6, Z, 0.7, 0.12, { color: C.dark, d: 1 }) }
    if (h > 95) { q.pipe('steel', [0, Y, 0], [0, Y + 20, 0], 0.16); q.sphere('light', 0, Y + 20, 0, 0.28, { color: [3, 0.12, 0.05] }) }
    if (h > 60) for (const [a, b] of [[-1, -1], [1, 1]]) q.sphere('light', a * W / 2, Y + 1.2, b * D / 2, 0.2, { color: [3, 0.12, 0.05] })
  })
}

function build(w) {
  const { kit: k, lamps, rnd } = w
  w.streetTrees = []; w.parkTrees = []
  for (const b of BLOCKS) {
    const [i, j] = b, cx = i * P, cz = j * P, ring = Math.max(Math.abs(i), Math.abs(j)), fine = ring <= 2, r = mulberry(1000 + (i + 9) * 31 + (j + 9) * 977)
    k.box('paving', cx, -0.3, cz, SIDE, 0.46, SIDE, { color: 0xb4b2ac, c: true })
    for (const s of [-1, 1]) { k.box('concrete', cx + s * (SIDE / 2 - 0.09), -0.3, cz, 0.3, 0.475, SIDE + 0.12, { color: 0x8f8d88 }); k.box('concrete', cx, -0.3, cz + s * (SIDE / 2 - 0.09), SIDE + 0.12, 0.475, 0.3, { color: 0x8f8d88 }) }
    if (PARK(b)) { park(w, k); continue }
    const core = Math.max(0, 1 - ring / 5.5), H = () => 26 + r() * 46 + core * core * 95 * (0.35 + r()), a = SIDE - 9.5
    const plan = r()
    if (plan < 0.3) tower(k, r, a * 0.82, a * 0.8, H() * 1.25, cx, cz, fine)
    else if (plan < 0.65) { const f = 0.42 + r() * 0.12, g = 2.6; tower(k, r, a * f - g / 2, a, H(), cx - a / 2 + (a * f - g / 2) / 2, cz, fine); tower(k, r, a * (1 - f) - g / 2, a * 0.9, H(), cx + a / 2 - (a * (1 - f) - g / 2) / 2, cz, fine) }
    else for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (ring > 3 && r() < 0.3) continue; else tower(k, r, a / 2 - 1.6, a / 2 - 1.6, H() * 0.86, cx + sx * (a / 4 + 0.4), cz + sz * (a / 4 + 0.4), fine)
    if (ring > 2) continue
    // pavement furniture, on all four sides
    for (let s = 0; s < 4; s++) k.at(cx, 0.16, cz, s * Math.PI / 2, q => {
      const e = SIDE / 2 - 1.5
      for (let n = -2; n <= 2; n++) { const X = n * 13.4 + 3; if (Math.abs(X) > SIDE / 2 - 5) continue; const p = q.world(X, 0, e - 0.2); w.streetTrees.push({ x: p.x, z: p.z, y: 0.16, s: 0.62 + r() * 0.3, w: 0.95, r: r() * 6, c: r() }); q.box('steel', X, 0.0, e - 0.2, 1.5, 0.03, 1.5, { color: 0x4a4a48, d: 1 }) }
      for (const X of [-20, 6.5, 33]) if (Math.abs(X) < SIDE / 2 - 2) streetLamp(q, X - 0.4, 0, e + 0.5, 0, lamps, { h: 8.4, arm: 2.2, power: 230 })
      if (s % 2 === 0) { q.box('wood', -8, 0.42, e - 2.6, 1.9, 0.06, 0.5, { d: 1, color: 0xc49a68 }); q.box('wood', -8, 0.6, e - 2.88, 1.9, 0.4, 0.05, { rx: -0.15, d: 1, color: 0xc49a68 }); for (const g of [-0.7, 0.7]) q.box('paint', -8 + g, 0, e - 2.62, 0.07, 0.44, 0.45, { color: C.dark, d: 1 }); q.solid(-8, 0, e - 2.65, 1.9, 0.5, 0.5); q.cyl('paint', 14, 0, e, 0.13, 0.62, { color: C.red, d: 1 }); q.sphere('paint', 14, 0.64, e, 0.13, { color: C.red, d: 1 }); q.pipe('paint', [13.8, 0.42, e], [14.2, 0.42, e], 0.06, { color: C.red, d: 1 }) }
      if (s === 1 && ring > 0) busStop(q, -2, e - 0.7)
    })
  }
  // road markings and signals
  for (const L of LINES) if (Math.abs(L) < P * 3) for (let j = -3; j <= 3; j++) {
    const c = j * P, a = c - SIDE / 2 + 5.6, b = c + SIDE / 2 - 5.6
    for (const v of [0, 1]) k.at(v ? c : L, 0, v ? L : c, v ? Math.PI / 2 : 0, q => {
      const len = (b - a) / 2 * 2
      for (const s of [-0.13, 0.13]) q.box('mark', s, 0.0, 0, 0.1, 0.018, len, { color: 0xd9a92c }); for (const s of [-1, 1]) for (let t = 0; t < 7; t++) q.box('mark', s * ROAD_W / 4, 0, -len / 2 + 5 + t * (len - 10) / 6, 0.12, 0.018, 3, { color: 0xd8d6cf })
      for (const e of [-1, 1]) { for (let t = 0; t < 11; t++) q.box('mark', -ROAD_W / 2 + 1.1 + t * (ROAD_W - 2.2) / 10, 0, e * (len / 2 + 3.4), 0.55, 0.018, 3, { color: 0xd8d6cf }); q.box('mark', e * ROAD_W / 4, 0, e * (len / 2 + 0.9), ROAD_W / 2 - 0.5, 0.018, 0.42, { color: 0xd8d6cf }) }
    })
  }
  w.signals = []
  for (const X of LINES) for (const Z of LINES) if (Math.abs(X) < P * 2.6 && Math.abs(Z) < P * 2.6) for (let s = 0; s < 4; s++) k.at(X, 0.16, Z, s * Math.PI / 2, q => {
    // stands on the near-left corner, facing traffic that travels towards -z
    const x = -ROAD_W / 2 - 0.8, z = ROAD_W / 2 + 1.2
    q.pipe('paint', [x, 0, z], [x, 6.2, z], 0.09, { color: C.dark }); q.pipe('paint', [x, 6, z], [x + 4.6, 6.2, z], 0.06, { color: C.dark }); q.solid(x, 0, z, 0.25, 3, 0.25)
    for (const [hx, hy] of [[x + 4.4, 5.35], [x, 2.6]]) { q.box('paint', hx, hy, z + 0.05, 0.34, 1.05, 0.24, { color: 0x15171a }); for (let c = 0; c < 3; c++) { q.cyl('paint', hx, hy + 0.12 + (2 - c) * 0.32, z + 0.22, 0.135, 0.16, { rx: 1.5708, color: 0x101214, d: 1 }); w.signals.push({ p: q.world(hx, hy + 0.2 + (2 - c) * 0.32, z + 0.26).toArray(), axis: s % 2, c }) } }
  })
  for (let i = 0; i < 150; i++) { const L = LINES[3 + ((rnd() * 4) | 0)] ?? 44, t = (rnd() - 0.5) * 440, o = (rnd() - 0.5) * 13, v = rnd() > 0.5; w.decals.push({ t: [0, 1, 3, 0, 1][i % 5], x: v ? L + o : t, z: v ? t : L + o, w: 1.2 + rnd() * 2.6, l: 1.2 + rnd() * 4, r: ((rnd() * 4) | 0) * 1.571 }) }
  const R = P / 2; w.oldSkids.push([[R - 3.4, 60], [R - 3.4, 40], [R - 3.3, 22], [R - 3.0, 8]], [[R + 3.6, -70], [R + 3.7, -52], [R + 4.1, -34]], [[R + 7, 40], [R + 1, 46], [R - 8, 47.5], [R - 24, 47.5]], [[-R - 4, 30], [-R - 4, 8], [-R - 3.4, -14]])
  for (let q = 0; q < w.oldSkids.length; q++) w.oldSkids[q] = w.oldSkids[q].flatMap((p, i, a) => (i === a.length - 1 ? [p] : Array.from({ length: 16 }, (_, t) => [p[0] + (a[i + 1][0] - p[0]) * t / 16, p[1] + (a[i + 1][1] - p[1]) * t / 16])))
  k.at(P * 2 + 20, 0.16, -P + 12, 0.8, q => towerCrane(q, 70, 34))
  const add = (kind, x, z, size, mass, y = 0.16) => w.props.push({ kind, p: [x, y, z], yaw: rnd() * 6, size, mass })
  for (let i = 0; i < 7; i++) add('cone', R + 6.4, -20 - i * 3, [0.42, 0.72, 0.42], 3, 0)
  for (const [x, z] of [[R - 12, 16], [R + 11.6, 6], [R - 12, -26], [-R + 12, 30], [R + 12, 52]]) add('bin', x, z, [0.6, 1.1, 0.6], 22)
  for (const [x, z, y] of [[R + 13.5, 20, 0.16], [R + 14.4, 20.3, 0.16], [R + 13.9, 20.1, 0.98]]) add('crate', x, z, [0.7, 0.7, 0.7], 14, y)
  switchBox(w, R - 13.4, 27, Math.PI, on => (on ? 'Cut the street lighting' : 'Restore the street lighting'), on => (on ? 'Street lighting restored' : 'Street lighting off'))
}

function busStop(q, x, z) {
  q.box('steel', x, 0, z - 0.7, 4.6, 0.08, 0.1); for (const s of [-1, 0, 1]) q.box('paint', x + s * 2.2, 0, z - 0.7, 0.08, 2.5, 0.08, { color: C.dark }); q.box('paint', x, 2.5, z - 0.1, 4.9, 0.12, 1.7, { color: C.dark }); q.box('mesh', x, 0.3, z - 0.7, 4.4, 1.9, 0.02, { d: 1 }); q.box('wood', x, 0.45, z - 0.4, 3, 0.06, 0.4, { color: 0xc49a68, d: 1 }); q.box('paint', x + 2.7, 0.3, z - 0.1, 0.16, 2, 1.25, { color: C.dark }); q.box('light', x + 2.61, 0.45, z - 0.1, 0.02, 1.7, 1.05, { color: [1.5, 1.7, 1.9] }); q.solid(x, 0, z - 0.7, 4.6, 2.5, 0.12); q.solid(x + 2.7, 0, z - 0.1, 0.2, 2.4, 1.25)
}

function park(w, k) {
  const g = 25.5
  // kerbs hold the raised lawns, whose ground comes from the terrain itself
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { for (const e of [-1, 1]) { k.box('concrete', sx * 15.5, 0.1, sz * 15.5 + e * 9.3, 19.4, 0.44, 0.8, { color: 0xa9a59a, c: true }); k.box('concrete', sx * 15.5 + e * 9.3, 0.1, sz * 15.5, 0.8, 0.44, 17.8, { color: 0xa9a59a, c: true }) } for (let i = 0; i < 6; i++) w.parkTrees.push({ x: sx * 15.5 + (w.rnd() - 0.5) * 15, z: sz * 15.5 + (w.rnd() - 0.5) * 15, y: 0.5, s: 0.62 + w.rnd() * 0.35, w: 1, r: w.rnd() * 6, c: w.rnd() }) }
  // fountain
  k.cyl('stone', 0, 0.16, 0, 5, 0.62, { color: 0xb5b0a4, c: true }); k.cyl('glass', 0, 0.62, 0, 4.5, 0.18); k.cyl('stone', 0, 0.16, 0, 1.1, 1.9, { color: 0xb5b0a4, c: true }); k.cyl('stone', 0, 2, 0, 2.1, 0.3, { color: 0xb5b0a4 }); k.cyl('stone', 0, 2.3, 0, 0.45, 1.3, { color: 0xb5b0a4 }); k.sphere('steel', 0, 4.2, 0, 0.75)
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.at(Math.cos(a) * 7.2, 0.16, Math.sin(a) * 7.2, -a - Math.PI / 2, q => { if (i % 2) return; q.box('wood', 0, 0.42, 0, 2, 0.06, 0.5, { color: 0xc49a68 }); q.box('wood', 0, 0.6, -0.27, 2, 0.4, 0.05, { rx: -0.15, color: 0xc49a68 }); for (const s of [-0.75, 0.75]) q.box('paint', s, 0, 0, 0.07, 0.44, 0.45, { color: C.dark }); q.solid(0, 0, 0, 2, 0.5, 0.5) }) }
  for (const [x, z] of [[-4.4, -12], [4.4, 12], [-12, 4.4], [12, -4.4], [g, 4.4], [-g, -4.4]]) { k.cyl('paint', x, 0.16, z, 0.07, 3.4, { color: C.dark, c: true }); k.sphere('light', x, 3.75, z, 0.24, { color: [1, 0.8, 0.55] }); w.lamps.push({ pos: [x, 3.75, z], color: 0xffc98a, power: 48, range: 18 }) }
}
export default def
