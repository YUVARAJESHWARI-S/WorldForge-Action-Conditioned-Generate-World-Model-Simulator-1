// Deterministic noise. Everything in a world is derived from these functions and a seed,
// so geometry is identical on every visit (spatial persistence).

export function mulberry(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))

const G = []
for (let i = 0; i < 16; i++) G.push(Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2))

export class Noise {
  constructor(seed = 1) {
    const r = mulberry(seed)
    const p = Array.from({ length: 256 }, (_, i) => i)
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]] }
    this.p = new Uint8Array(512)
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255]
  }

  /** 2D gradient noise, about -1..1 */
  get(x, y) {
    const p = this.p
    const xi = Math.floor(x), yi = Math.floor(y)
    const xf = x - xi, yf = y - yi
    const X = xi & 255, Y = yi & 255
    const g = (ix, iy, dx, dy) => { const h = (p[p[ix & 255] + (iy & 255)] & 15) * 2; return G[h] * dx + G[h + 1] * dy }
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10)
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10)
    const a = g(X, Y, xf, yf), b = g(X + 1, Y, xf - 1, yf)
    const c = g(X, Y + 1, xf, yf - 1), d = g(X + 1, Y + 1, xf - 1, yf - 1)
    return 1.5 * (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v)
  }

  fbm(x, y, oct = 5, lac = 2.03, gain = 0.5) {
    let s = 0, a = 0.5
    for (let i = 0; i < oct; i++) { s += a * this.get(x, y); x = x * lac + 17.3; y = y * lac - 9.1; a *= gain }
    return s
  }

  /**
   * Ridged multifractal (Musgrave). Each octave is folded (1-|n|)^2 into a sharp crest and
   * weighted by the octave before it, so detail gathers on ridges and valleys stay smooth.
   * Returns about 0..1.
   */
  ridged(x, y, oct = 6, lac = 2.07, gain = 2, H = 0.95) {
    let sum = 0, freq = 1, weight = 1, norm = 0
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(this.get(x * freq + i * 31.7, y * freq - i * 11.9))
      n *= n * weight
      weight = clamp(n * gain)
      const amp = Math.pow(freq, -H)
      sum += n * amp; norm += amp; freq *= lac
    }
    return sum / norm
  }
}

/** Nearest point on a polyline of [x, z, y?] points: distance, interpolated y and arc position. */
export function nearestOnPath(pts, x, z) {
  let best = 1e9, y = 0, s = 0, acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ay = 0] = pts[i], [bx, bz, by = 0] = pts[i + 1]
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz
    const t = clamp(((x - ax) * dx + (z - az) * dz) / L2)
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best) { best = d; y = lerp(ay, by, t); s = acc + t * Math.sqrt(L2) }
    acc += Math.sqrt(L2)
  }
  return { d: best, y, s }
}

/** Catmull-Rom subdivision of a control path. */
export function smoothPath(pts, step = 6) {
  const out = []
  const P = i => pts[clamp(i, 0, pts.length - 1)]
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      out.push([0, 1, 2].map(j => {
        const [p, q, r, s] = [a[j] ?? 0, b[j] ?? 0, c[j] ?? 0, d[j] ?? 0]
        return 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t)
      }))
    }
  }
  const e = pts[pts.length - 1]
  out.push([e[0], e[1], e[2] ?? 0])
  return out
}
