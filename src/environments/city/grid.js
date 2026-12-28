// Street grid: P = block pitch, roads run between blocks. Traffic keeps to the left.
export const P = 88
export const ROAD_W = 16
export const SIDE = P - ROAD_W
const R = 5
export const BLOCKS = []
for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) BLOCKS.push([i, j])
export const LINES = Array.from({ length: 2 * R + 2 }, (_, i) => (i - R - 0.5) * P)

const GREEN = 11, AMBER = 2.5, ALL_RED = 1.5, HALF = GREEN + AMBER + ALL_RED
/** Two-phase signal. axis 0 = traffic along z, 1 = along x. Returns 0 red, 1 amber, 2 green. */
export function signal(axis, t) {
  const p = (t + (axis ? HALF : 0)) % (HALF * 2)
  return p < GREEN ? 2 : p < GREEN + AMBER ? 1 : 0
}
