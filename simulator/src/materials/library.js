import { loadMaterial } from '../core/assets.js'
import { KINDS, createWeathered, createLight, createGlass, createMesh, createMarking, createFacade, createRock } from './weathered.js'

let lib
/** Materials are created once and shared by all worlds. */
export async function loadLibrary() {
  if (lib) return lib
  const names = [...new Set(Object.values(KINDS).map(k => k.tex))]
  const tex = Object.fromEntries(await Promise.all([...names, 'mossrock', 'gravel'].map(async n => [n, await loadMaterial(n)])))
  lib = {}
  for (const k of Object.keys(KINDS)) lib[k] = createWeathered(k, tex[KINDS[k].tex])
  lib.light = createLight()
  lib.glass = createGlass()
  lib.mesh = createMesh()
  lib.mark = createMarking()
  lib.facade = createFacade(tex.concrete)
  lib.rockMoss = createRock(tex.mossrock, { scale: 2.6, moss: 0.7 })
  lib.rockBrown = createRock(tex.rock, { scale: 2.6 })
  lib.rockSand = createRock(tex.sandstone, { scale: 4, strata: 0.8, tint: [0.95, 0.72, 0.55] })
  lib.ore = createRock(tex.gravel, { scale: 2.2, tint: [0.75, 0.62, 0.5], dust: 0.25 })
  lib.coal = createRock(tex.gravel, { scale: 2, tint: [0.2, 0.2, 0.21], dust: 0.08 })
  return lib
}
