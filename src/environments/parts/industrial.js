// Reusable industrial assemblies. Coordinates are local to the kit's current frame.
const C = { yellow: 0xd79a1c, blue: 0x35566e, grey: 0x7d8385, dark: 0x3a4044, white: 0xc9ccc8, red: 0x9c2f22, green: 0x486352, cream: 0xb9ae93, steel: 0x8f9698 }
export { C as COLORS }

/** Steel-framed factory hall with clad walls, window bands, roof monitor, doors and services. */
export function hall(k, { w, d, h, color = C.grey, trim = C.blue, doors = 2, vents = 4 }) {
  const bay = 6, nx = Math.round(w / bay), bx = w / nx
  k.box('concrete', 0, -0.6, 0, w + 0.8, 1.9, d + 0.8, {})
  k.solid(0, -1, 0, w + 0.8, h + 2, d + 0.8)
  const wy = 1.3, bandY = h * 0.55, bandH = 2.2
  for (const s of [-1, 1]) {
    k.box('corrugated', 0, wy, s * d / 2, w, bandY - wy, 0.22, { color }); k.box('corrugated', 0, bandY + bandH, s * d / 2, w, h - bandY - bandH, 0.22, { color })
    k.box('glass', 0, bandY, s * d / 2, w - 0.4, bandH, 0.1)
    for (let i = 0; i <= nx; i++) {
      const x = -w / 2 + i * bx
      k.box('paint', x, 0, s * (d / 2 + 0.24), 0.34, h + 0.2, 0.3, { color: trim })
      if (i < nx) { for (let m = 1; m < 4; m++) k.box('paint', x + m * bx / 4, bandY, s * (d / 2 + 0.02), 0.07, bandH, 0.18, { color: C.dark, d: 1 }); k.box('paint', x + bx / 2, bandY + bandH / 2, s * (d / 2 + 0.02), bx, 0.07, 0.18, { color: C.dark, d: 1 }) }
    }
    for (const y of [bandY - 0.12, bandY + bandH]) k.box('paint', 0, y, s * (d / 2 + 0.1), w + 0.2, 0.18, 0.3, { color: trim })
    k.box('paint', 0, h - 0.1, s * (d / 2 + 0.22), w + 0.7, 0.32, 0.5, { color: C.dark })
    for (let i = 0; i <= nx; i += 3) k.pipe('paint', [-w / 2 + i * bx + 0.6, 0.2, s * (d / 2 + 0.25)], [-w / 2 + i * bx + 0.6, h, s * (d / 2 + 0.25)], 0.09, { color: C.dark, d: 1 })
  }
  for (const s of [-1, 1]) { k.box('corrugated', s * w / 2, wy, 0, 0.22, h - wy, d, { color }); for (let i = 0; i <= 4; i++) k.box('paint', s * (w / 2 + 0.22), 0, -d / 2 + i * d / 4, 0.3, h + 0.2, 0.34, { color: trim }) }
  // low-pitch roof and raised monitor
  const a = 0.075, hw = d / 2 / Math.cos(a) + 0.5
  for (const s of [-1, 1]) k.box('corrugated', 0, h + d / 4 * Math.tan(a) - 0.05, s * d / 4, w + 0.8, 0.14, hw, { rx: s * a, color: C.steel })
  const ry = h + d / 2 * Math.tan(a)
  k.box('corrugated', 0, ry - 0.2, 0, w * 0.82, 2, 3.6, { color }); k.box('glass', 0, ry + 0.5, 0, w * 0.8, 0.9, 3.68); k.box('paint', 0, ry + 1.8, 0, w * 0.84, 0.16, 4.4, { color: C.dark })
  for (let i = 0; i < vents; i++) { const x = -w / 2 + (i + 0.5) * w / vents, z = (i % 2 ? 1 : -1) * d * 0.3; k.cyl('steel', x, h, z, 0.7, 1.7); k.cyl('paint', x, h + 1.9, z, 1.05, 0.35, { shape: 'cone', color: C.steel }); k.cyl('steel', x, h + 1.6, z, 0.5, 0.4, { d: 1 }) }
  // roller doors with bollards and lamps
  for (let i = 0; i < doors; i++) {
    const x = (i - (doors - 1) / 2) * w / doors, z = d / 2 + 0.16
    k.box('corrugated', x, 0, z, 5, 5.2, 0.16, { rz: 0, color: C.steel }); k.box('paint', x, 5.2, z + 0.05, 5.8, 0.5, 0.5, { color: C.yellow })
    for (const s of [-1, 1]) { k.box('paint', x + s * 2.7, 0, z + 0.05, 0.4, 5.2, 0.35, { color: C.yellow }); k.cyl('paint', x + s * 3.4, 0, z + 1.2, 0.11, 1.1, { color: C.yellow, c: true, d: 1 }) }
    k.box('concrete', x, -0.35, z + 2, 6.4, 0.42, 4)
    k.box('paint', x, 6.3, z + 0.5, 0.5, 0.2, 0.8, { color: C.dark, d: 1 }); k.box('light', x, 6.22, z + 0.55, 0.36, 0.08, 0.6, { color: [1, 0.8, 0.55], d: 1 })
  }
  k.box('paint', w / 2 - 3, 0, d / 2 + 0.2, 1.1, 2.2, 0.12, { color: C.dark })
}

/** Open multi-storey steel structure: crushers, screens and hoppers on grated floors. */
export function processTower(k, { w = 14, d = 12, floors = 5, fh = 6, clad = 0x6b7f86 }) {
  const cols = [-1, 0, 1]
  for (const i of cols) for (const j of cols) if (i || j) { k.box('concrete', i * w / 2, -0.8, j * d / 2, 1.3, 1.2, 1.3); k.box('steel', i * w / 2, 0.4, j * d / 2, 0.42, floors * fh, 0.42, { color: 0x6f7678 }); k.solid(i * w / 2, 0, j * d / 2, 0.6, 5, 0.6) }
  for (let f = 1; f <= floors; f++) {
    const y = f * fh
    k.box('steel', 0, y - 0.1, 0, w + 0.6, 0.1, d + 0.6, { color: 0x6d7375 })
    for (const j of cols) k.box('steel', 0, y - 0.55, j * d / 2, w, 0.45, 0.24, { color: 0x6f7678 })
    for (const i of cols) k.box('steel', i * w / 2, y - 0.5, 0, 0.24, 0.4, d, { color: 0x6f7678 })
    const e = 0.2
    k.rail([[-w / 2 - e, y, -d / 2 - e], [w / 2 + e, y, -d / 2 - e], [w / 2 + e, y, d / 2 + e], [-w / 2 - e, y, d / 2 + e], [-w / 2 - e, y, -d / 2 - e]])
    for (const [a, b] of [[-1, 0], [0, 1]]) for (const j of [-1, 1]) if ((f + a + j) % 2) k.beam('steel', [a * w / 2, y - fh, j * d / 2], [b * w / 2, y - 0.5, j * d / 2], 0.14, 0.14, { color: 0x6f7678 })
    if (f < floors) k.at(w / 2 + 1.4, y - fh, -d / 2 + 0.5, 0, q => q.stairs(0, 0, 0, 1.1, fh, d - 1))
    k.box('light', -w / 2 + 1, y - 0.7, d / 2 - 0.6, 0.9, 0.08, 0.16, { color: [1, 0.85, 0.62], d: 1 })
    if (f === 2 || f === floors) { for (const j of [-1, 1]) k.box('corrugated', 0, y, j * (d / 2 + 0.3), w + 0.7, fh * 0.8, 0.12, { color: clad }); k.box('corrugated', -w / 2 - 0.3, y, 0, 0.12, fh * 0.8, d + 0.7, { color: clad }) }
  }
  // machines
  k.cyl('paint', 0, fh, 0, 2.4, 3.4, { color: C.green }); k.cyl('steel', 0, fh + 3.4, 0, 2.9, 0.5); k.box('paint', 3.8, fh, 1, 1.4, 1.6, 2.2, { color: C.blue }); k.cyl('steel', 2.7, fh + 0.8, 1, 0.8, 0.3, { rz: 1.57 })
  k.box('paint', -0.5, fh * 3, 0, 7, 1.8, 4, { rz: 0.16, color: C.yellow }); k.box('steel', -0.5, fh * 3 + 1.9, 0, 7.2, 0.2, 4.2, { rz: 0.16 })
  k.at(0, fh * 4 + 3.4, 0, 0, q => { q.cyl('rust', 0, -2.4, 0, 3, 2.8, { shape: 'cone', rx: Math.PI, color: 0xb9aaa0 }); q.cyl('rust', 0, 0.3, 0, 3, 1.2, { color: 0xb9aaa0 }) })
  k.pipe('steel', [-3, fh * 4, 2], [-3, fh, 2], 0.45); k.pipe('steel', [-3, fh, 2], [-0.5, fh + 3.6, 0.6], 0.4)
}

/** Inclined conveyor gallery. Returns the belt line for the moving ore. */
export function conveyor(k, a, b, ground, { w = 2.2, cover = true, every = 24, color = C.blue } = {}) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / every)), lift = (p, h) => [p[0], p[1] + h, p[2]]
  k.truss('paint', lift(a, -0.9), lift(b, -0.9), w, 2, { color, bay: 2.6 })
  k.beam('rubber', lift(a, 0.42), lift(b, 0.42), w * 0.52, 0.06); k.beam('rubber', lift(a, -0.25), lift(b, -0.25), w * 0.5, 0.04)
  const m = Math.round(L / 1.6)
  const dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, sx = dz, sz = -dx
  for (let i = 0; i <= m; i++) { const t = i / m, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + 0.32, z = a[2] + (b[2] - a[2]) * t; k.pipe('steel', [x - sx * 0.65, y, z - sz * 0.65], [x + sx * 0.65, y, z + sz * 0.65], 0.07, { d: 1 }) }
  if (cover) for (const s of [-1, 1]) k.beam('corrugated', [a[0] + sx * s * w * 0.3, a[1] + 2.0, a[2] + sz * s * w * 0.3], [b[0] + sx * s * w * 0.3, b[1] + 2.0, b[2] + sz * s * w * 0.3], w * 0.72, 0.06, { color: 0xb5b9b6 })
  // service walkway
  const o = w / 2 + 0.5, A = [a[0] + sx * o, a[1] - 0.8, a[2] + sz * o], B = [b[0] + sx * o, b[1] - 0.8, b[2] + sz * o]
  k.beam('steel', A, B, 0.9, 0.06); k.rail([[A[0] + sx * 0.42, A[1], A[2] + sz * 0.42], [B[0] + sx * 0.42, B[1], B[2] + sz * 0.42]])
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 1, z = a[2] + (b[2] - a[2]) * t, g = ground(x, z)
    if (y - g < 2) continue
    for (const s of [-1, 1]) {
      const top = [x + sx * s * w / 2, y, z + sz * s * w / 2], foot = [x + sx * s * (w / 2 + (y - g) * 0.12), g, z + sz * s * (w / 2 + (y - g) * 0.12)]
      k.beam('paint', foot, top, 0.3, 0.3, { color }); k.box('concrete', foot[0], g - 0.7, foot[2], 1.3, 1.1, 1.3); k.solid(foot[0], g, foot[2], 0.6, 5, 0.6)
    }
    const e = Math.max(1, Math.round((y - g) / 5))
    for (let j = 0; j < e; j++) { const P = (s, q) => [x + sx * s * (w / 2 + (y - g) * (1 - q) * 0.12), g + (y - g) * q, z + sz * s * (w / 2 + (y - g) * (1 - q) * 0.12)]; k.beam('paint', P(-1, j / e), P(1, (j + 1) / e), 0.12, 0.12, { color, d: 1 }); k.beam('paint', P(1, j / e), P(-1, (j + 1) / e), 0.12, 0.12, { color, d: 1 }); k.beam('paint', P(-1, (j + 1) / e), P(1, (j + 1) / e), 0.16, 0.16, { color }) }
  }
  // drive heads
  for (const p of [a, b]) { k.box('paint', p[0], p[1] - 0.9, p[2], w + 0.7, 1.7, w + 0.4, { ry: Math.atan2(dx, dz), color: C.yellow }) }
  const v = k.world(a[0], a[1] + 0.5, a[2]).toArray(), u = k.world(b[0], b[1] + 0.5, b[2]).toArray()
  return { a: v, b: u, w: w * 0.4 }
}

export function silo(k, x, z, r, h, { mat = 'concrete', color = 0xffffff } = {}) {
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.box('concrete', x + Math.cos(a) * r * 0.86, -0.5, z + Math.sin(a) * r * 0.86, 0.7, 5.2, 0.7) }
  k.cyl(mat, x, 4.6, z, r, h, { color }); k.cyl('steel', x, 1.6, z, r * 0.92, 3, { shape: 'cone', rx: Math.PI }); k.cyl('steel', x, 4.6 + h, z, r * 1.02, 1.6, { shape: 'cone' })
  for (let y = 8; y < h + 4; y += 4) k.cyl('steel', x, y, z, r + 0.05, 0.16, { d: 1 })
  k.solid(x, 0, z, r * 1.7, 9, r * 1.7)
  for (const s of [-0.25, 0.25]) k.pipe('paint', [x + s, 0, z + r + 0.25], [x + s, 4.6 + h, z + r + 0.25], 0.035, { color: C.yellow, d: 1 })
  for (let y = 0.5; y < h + 4.6; y += 0.45) k.pipe('paint', [x - 0.25, y, z + r + 0.25], [x + 0.25, y, z + r + 0.25], 0.02, { color: C.yellow, d: 1 })
}

export function tank(k, x, z, r, h, color = C.white) {
  k.cyl('concrete', x, -0.7, z, r + 0.6, 1); k.cyl('paint', x, 0.3, z, r, h, { color, c: true }); k.cyl('paint', x, h + 0.3, z, r, 1.1, { shape: 'cone', color })
  for (let y = 2.2; y < h; y += 2.2) k.cyl('paint', x, y, z, r + 0.02, 0.07, { color, d: 1 })
  // helical stair
  const n = Math.round(h / 0.24), R = r + 0.55
  for (let i = 0; i < n; i++) { const a = i * 0.24 / r * 1.25; k.box('steel', x + Math.cos(a) * R, 0.5 + i * h / n, z + Math.sin(a) * R, 0.95, 0.05, 0.3, { ry: -a, d: 1 }); if (i % 4 === 0) k.pipe('paint', [x + Math.cos(a) * (R + 0.45), 0.5 + i * h / n, z + Math.sin(a) * (R + 0.45)], [x + Math.cos(a) * (R + 0.45), 1.6 + i * h / n, z + Math.sin(a) * (R + 0.45)], 0.025, { color: C.yellow, d: 1 }) }
  const top = Array.from({ length: 25 }, (_, i) => [x + Math.cos(i * Math.PI / 12) * (r - 0.15), h + 0.3, z + Math.sin(i * Math.PI / 12) * (r - 0.15)])
  k.rail(top)
  k.pipe('steel', [x, 1, z + r], [x, 1, z + r + 3], 0.22); k.cyl('paint', x, 0.7, z + r + 1.4, 0.42, 0.7, { color: C.red, d: 1 })
}

export function chimney(k, x, z, r, h) {
  k.cyl('concrete', x, -1, z, r * 1.7, 3, { c: true })
  const n = 9
  for (let i = 0; i < n; i++) { const q = r * (1 - 0.28 * i / n); k.cyl('paint', x, 2 + i * (h - 2) / n, z, q, (h - 2) / n + 0.02, { color: i > n - 5 && (i - n) % 2 ? C.red : 0xb4b0a6 }) }
  for (const f of [0.45, 0.75, 0.97]) {
    const y = h * f, q = r * (1 - 0.28 * f) + 0.9
    k.cyl('steel', x, y, z, q, 0.12); k.rail(Array.from({ length: 13 }, (_, i) => [x + Math.cos(i * Math.PI / 6) * q, y + 0.1, z + Math.sin(i * Math.PI / 6) * q]))
    for (let i = 0; i < 4; i++) k.sphere('light', x + Math.cos(i * 1.571) * q, y + 1.3, z + Math.sin(i * 1.571) * q, 0.14, { color: [3, 0.12, 0.05] })
  }
  k.pipe('steel', [x + r + 0.2, 1, z], [x + r * 0.76 + 0.1, h, z], 0.05, { d: 1 })
}

export function container(k, x, y, z, ry, color) {
  k.at(x, y, z, ry, q => {
    q.box('corrugated', 0, 0.12, 0, 2.38, 2.36, 5.98, { color, c: true })
    for (const s of [-1, 1]) for (const e of [-1, 1]) { q.box('paint', s * 1.17, 0, e * 2.98, 0.16, 2.6, 0.16, { color }); q.box('steel', s * 1.17, 2.48, e * 2.98, 0.2, 0.13, 0.2, { d: 1 }); q.box('steel', s * 1.17, 0, e * 2.98, 0.2, 0.13, 0.2, { d: 1 }) }
    for (const s of [-1, 1]) for (const h of [0.02, 2.44]) q.box('paint', s * 1.18, h, 0, 0.12, 0.14, 5.9, { color })
    for (const e of [-1, 1]) for (const h of [0.02, 2.44]) q.box('paint', 0, h, e * 2.99, 2.3, 0.14, 0.12, { color })
    for (const s of [-0.75, -0.35, 0.35, 0.75]) q.pipe('steel', [s, 0.25, 3.06], [s, 2.4, 3.06], 0.025, { d: 1 })
  })
}

export function pipeRack(k, pts, ground, pipes = 5) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 7)), ry = Math.atan2(b[0] - a[0], b[1] - a[1]), g = ground(a[0], a[1])
    k.at(a[0], g, a[1], ry, q => {
      for (let j = 0; j <= n; j++) { const z = j * L / n; for (const s of [-1, 1]) { q.box('paint', s * 1.7, -0.4, z, 0.28, 6.4, 0.28, { color: C.blue }); q.solid(s * 1.7, 0, z, 0.4, 5, 0.4) } for (const y of [4.4, 5.8]) q.box('paint', 0, y, z, 3.7, 0.24, 0.24, { color: C.blue }) }
      const col = [0xb7b9b4, C.steel, C.green, C.yellow, 0xa4a9a8, C.red]
      for (let p = 0; p < pipes; p++) { const x = -1.3 + p * 2.6 / Math.max(1, pipes - 1), r = [0.24, 0.16, 0.2, 0.09, 0.26][p % 5]; for (const y of [4.64, 6.04]) if ((p + (y > 5 ? 1 : 0)) % 3 || pipes < 4) { q.pipe('paint', [x, y + r, -1], [x, y + r, L + 1], r, { color: col[(p + (y > 5 ? 2 : 0)) % 6] }); for (let j = 1; j < n; j += 2) q.cyl('steel', x, y + r - 0.05, j * L / n + 2, r + 0.07, 0.1, { rx: 1.5708, d: 1 }) } }
    })
  }
}

export function floodMast(k, x, y, z, lamps, h = 16) {
  k.lattice('steel', x, z, y, y + h, 0.9, { t: 0.08, bay: 1.3, taper: 0.6 }); k.box('steel', x, y + h, z, 2.6, 0.15, 1.2)
  for (const s of [-1, 0, 1]) for (const e of [-1, 1]) { k.box('paint', x + s * 0.85, y + h + 0.2, z + e * 0.6, 0.6, 0.45, 0.22, { rx: e * 0.6, color: C.dark, d: 1 }); k.box('light', x + s * 0.85, y + h + 0.18, z + e * 0.73, 0.5, 0.36, 0.05, { rx: e * 0.6, color: [1, 0.9, 0.74] }) }
  lamps.push({ pos: [x, y + h - 0.5, z + 1.5], color: 0xffe2b8, power: 900, range: 70 })
}

export function streetLamp(k, x, y, z, ry, lamps, { h = 8, power = 190, arm = 1.9, color = C.dark } = {}) {
  k.at(x, y, z, ry, q => {
    q.cyl('paint', 0, 0, 0, 0.16, 0.9, { color, d: 1 }); q.pipe('paint', [0, 0, 0], [0, h, 0], 0.075, { color }); q.pipe('paint', [0, h - 0.1, 0], [0, h + 0.35, arm], 0.05, { color })
    q.box('paint', 0, h + 0.3, arm + 0.25, 0.3, 0.1, 0.75, { color }); q.box('light', 0, h + 0.265, arm + 0.28, 0.22, 0.04, 0.55, { color: [1, 0.83, 0.6] }); q.solid(0, 0, 0, 0.25, 3, 0.25)
    const p = q.world(0, h, arm + 0.3); lamps.push({ pos: p.toArray(), power, range: 30, color: 0xffcf98 })
  })
}

/** Rigid mining truck built from kit parts; origin on the ground, front is -z. */
export function haulTruck(k, load = true) {
  const Y = C.yellow
  k.box('paint', 0, 1.5, 0.2, 2.6, 0.7, 8.6, { color: 0x4a4a48 })
  for (const [z, w] of [[-3, 0], [2.6, 1]]) for (const s of [-1, 1]) for (const o of w ? [0, 1] : [0]) { const x = s * (w ? 1.55 + o * 0.95 : 2.05); k.pipe('rubber', [x - 0.42, 1.45, z], [x + 0.42, 1.45, z], 1.45, { color: 0x777777 }); k.pipe('paint', [x - 0.44, 1.45, z], [x + 0.44, 1.45, z], 0.78, { color: Y }); k.pipe('steel', [x - 0.47, 1.45, z], [x + 0.47, 1.45, z], 0.3, { d: 1 }) }
  k.box('paint', 0, 2.2, -4.2, 3.4, 2, 1.8, { color: Y }); for (let i = 0; i < 7; i++) k.box('paint', 0, 2.35 + i * 0.24, -5.12, 2.3, 0.1, 0.08, { color: C.dark, d: 1 })
  k.box('paint', 0, 4.2, -3.8, 5.6, 0.2, 2.8, { color: Y }); k.box('paint', 0, 1.4, -5.05, 4.8, 0.7, 0.4, { color: Y })
  k.box('paint', -1.5, 4.4, -3.7, 2, 0.75, 2, { color: Y }); k.box('glass', -1.5, 5.15, -3.7, 1.92, 0.9, 1.92); k.box('paint', -1.5, 6.05, -3.7, 2.2, 0.16, 2.3, { color: Y }); for (const s of [-1, 1]) for (const e of [-1, 1]) k.box('paint', -1.5 + s * 0.95, 5.1, -3.7 + e * 0.95, 0.12, 1, 0.12, { color: Y })
  k.box('paint', 1.4, 4.4, -3.7, 1.6, 0.9, 1.8, { color: C.dark }); k.rail([[-2.7, 4.4, -5.1], [2.7, 4.4, -5.1], [2.7, 4.4, -2.5]])
  k.at(0, 3.3, 0.6, 0, q => {                                            // dump body
    q.box('paint', 0, 0, 0.8, 5, 0.25, 7, { rx: 0.1, color: Y }); for (const s of [-1, 1]) { q.box('paint', s * 2.55, 0.1, 0.6, 0.2, 2, 7.2, { rx: 0.05, color: Y }); for (let i = 0; i < 5; i++) q.box('paint', s * 2.72, 0.1, -2.4 + i * 1.5, 0.2, 2, 0.22, { color: Y, d: 1 }) }
    q.box('paint', 0, 0.3, -2.9, 5.2, 2.1, 0.22, { rx: -0.35, color: Y }); q.box('paint', 0, 2.55, -4.5, 5.4, 0.18, 3, { rx: 0.06, color: Y })
    if (load) for (const [x, y, z, r] of [[0, 1.1, 0.4, 2.1], [-1, 1, -1.2, 1.5], [1, 0.9, 1.9, 1.5], [0.9, 1.1, -0.9, 1.4], [-1, 0.9, 1.9, 1.4]]) q.sphere('coal', x, y, z, r, { sy: 0.6 })
  })
  for (const s of [-1, 1]) { k.box('light', s * 1.7, 1.75, -5.28, 0.5, 0.3, 0.05, { color: [1, 0.95, 0.85] }); k.box('light', s * 1.4, 1.7, 4.55, 0.3, 0.2, 0.05, { color: [1.2, 0.05, 0.03] }); k.pipe('steel', [s * 1.6, 2, -1.8], [s * 1.6, 3.2, 0.4], 0.16, { d: 1 }) }
  for (let i = 0; i < 8; i++) k.box('steel', -2.55, 0.8 + i * 0.45, -4.9 + i * 0.05, 0.6, 0.06, 0.3, { d: 1 })
}

/** Tower crane with counterweight, jib, trolley and load. */
export function towerCrane(k, h = 42, jib = 38) {
  const Y = C.yellow
  k.box('concrete', 0, -0.6, 0, 5, 1.4, 5, { c: true }); k.lattice('paint', 0, 0, 0.8, h, 1.8, { color: Y, bay: 1.8, t: 0.13 })
  k.box('paint', 0, h, 0, 2.6, 1, 2.6, { color: Y }); k.box('paint', 1.7, h + 0.4, 0.8, 1.2, 1.9, 1.6, { color: C.white }); k.box('glass', 1.75, h + 1, 0.9, 1.25, 1, 1.55)
  k.lattice('paint', 0, 0, h + 1, h + 8, 1.3, { color: Y, taper: 0.25, bay: 1.4, t: 0.1, solid: false })
  k.truss('paint', [0, h + 1, 0.6], [0, h + 1, jib], 1.4, 1.3, { color: Y, bay: 1.5 }); k.truss('paint', [0, h + 1, -0.6], [0, h + 1, -12], 1.4, 0.9, { color: Y, bay: 1.5 })
  for (let i = 0; i < 4; i++) k.box('concrete', 0, h - 1.4, -9 - i * 0.75, 1.8, 2.8, 0.65)
  for (const s of [-1, 1]) { k.pipe('steel', [s * 0.2, h + 8, 0], [s * 0.6, h + 2.3, jib * 0.62], 0.04); k.pipe('steel', [s * 0.2, h + 8, 0], [s * 0.6, h + 1.9, -11], 0.04) }
  const t = jib * 0.55; k.box('paint', 0, h + 0.4, t, 1.6, 0.5, 1.4, { color: C.dark }); for (const s of [-0.3, 0.3]) k.pipe('steel', [s, h + 0.4, t], [s, 16, t], 0.025)
  k.box('paint', 0, 15.2, t, 0.6, 0.9, 0.4, { color: Y }); for (let i = 0; i < 5; i++) k.box('rust', -0.5 + i * 0.25, 13.4, t, 0.16, 0.16, 7)
  for (const e of [-3, 3]) k.pipe('steel', [0, 15.3, t], [0, 13.6, t + e], 0.02)
  k.sphere('light', 0, h + 8.3, 0, 0.2, { color: [3, 0.12, 0.05] }); k.sphere('light', 0, h + 2.6, jib, 0.16, { color: [3, 0.12, 0.05] })
}
