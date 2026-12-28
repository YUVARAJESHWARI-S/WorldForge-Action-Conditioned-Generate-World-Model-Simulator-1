import { clamp } from '../core/noise.js'

/**
 * Regular height grid sampled once from a world's height function. Rendering, physics, grass
 * and prop placement all read this grid, so what you see is exactly what you walk on.
 */
export class HeightField {
  constructor(heightFn, size = 1024, cells = 512) {
    this.size = size; this.cells = cells; this.n = cells + 1; this.step = size / cells
    this.data = new Float32Array(this.n * this.n)
    this.fn = heightFn
  }

  /** Fill in slices so that the loading screen can paint. */
  * fill(rows = 48) {
    const { n, step, size } = this
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) this.data[j * n + i] = this.fn(i * step - size / 2, j * step - size / 2)
      if (j % rows === rows - 1) yield j / n
    }
  }

  at(x, z) {
    const { n, step, size, data } = this
    const fx = clamp((x + size / 2) / step, 0, n - 1.001), fz = clamp((z + size / 2) / step, 0, n - 1.001)
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i
    // same diagonal as the render mesh and Rapier's heightfield
    const a = data[k], b = data[k + 1], c = data[k + n], d = data[k + n + 1]
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
  }

  normal(x, z, out = [0, 1, 0], e = this.step) {
    const dx = this.at(x - e, z) - this.at(x + e, z), dz = this.at(x, z - e) - this.at(x, z + e)
    const l = Math.hypot(dx, 2 * e, dz)
    out[0] = dx / l; out[1] = 2 * e / l; out[2] = dz / l
    return out
  }

  /** Lowest ground under a footprint, used to seat buildings on slopes. */
  minAround(x, z, r) {
    let m = Infinity
    for (let a = 0; a < 8; a++) m = Math.min(m, this.at(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r))
    return Math.min(m, this.at(x, z))
  }
}
