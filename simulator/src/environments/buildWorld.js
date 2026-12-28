import { Group, Mesh, ConeGeometry } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { HeightField } from '../terrain/HeightField.js'
import { createTerrainMaterial } from '../terrain/terrainMaterial.js'
import { buildTerrain } from '../terrain/Terrain.jsx'
import { buildRoad, onRoad } from '../terrain/roads.js'
import { buildDecals } from '../decals/GroundDecals.js'
import { PhysicsWorld, initPhysics } from '../physics/PhysicsWorld.js'
import { loadLibrary } from '../materials/library.js'
import { loadMaterial, loadHDRI, loadNoise, loadWater } from '../core/assets.js'
import { shared } from '../shaders/global.js'
import { Kit } from '../kit/Kit.js'
import { buildRocks } from '../vegetation/rocks.js'
import { loadTree } from '../vegetation/trees.js'
import { carGeometry } from '../vehicles/carGeometry.js'
import { mulberry, Noise } from '../core/noise.js'

const paint = () => new Promise(r => setTimeout(r, 0))     // let the loading screen draw

/**
 * Turn an environment definition into a ready world. Only the chosen world is ever built, and
 * it is freed again when you leave it.
 */
export async function buildWorld(def, gl, report, alive = () => true) {
  const check = () => { if (!alive()) throw new Error('cancelled') }
  report('Loading scanned materials', 0.04)
  const [lib, layers, noise, hdris, water] = await Promise.all([
    loadLibrary(), Promise.all(def.ground.layers.map(loadMaterial)), loadNoise(),
    Promise.all([def.hdri, 'sunset', 'night'].map(loadHDRI)), def.water ? loadWater() : null, initPhysics(),
  ])
  shared.uNoise.value = noise
  check()

  report('Shaping terrain with ridged noise', 0.22)
  await paint()
  const field = new HeightField(def.height)
  for (const f of field.fill()) { report('Shaping terrain with ridged noise', 0.22 + f * 0.2); await paint(); check() }

  const rnd = mulberry(def.seed)
  const w = {
    def, field, hdris, water, lib, rnd, noise: new Noise(def.seed + 5),
    kit: new Kit(), lamps: [], switches: [], roads: [], decals: [], oldSkids: [], props: [], rocks: [], trees: [], plumes: [], sparks: [], belts: [], piles: [], blocks: [], extra: new Group(), trimesh: [],
  }
  w.groundAt = (x, z) => field.at(x, z) + (onRoad(w.roads, x, z) ? 0.05 : 0)
  w.surface = def.surface ?? ((x, z) => (w.roads.some(r => r.type === 'asphalt' && onRoad([r], x, z)) ? 0.1 : 1))
  w.grassBlocked = (x, z) => onRoad(w.roads, x, z, -0.3) || w.blocks.some(b => Math.abs(x - b[0]) < b[2] && Math.abs(z - b[1]) < b[3])

  report('Constructing buildings and machines', 0.45)
  await paint()
  def.build(w)
  check()

  report('Growing vegetation', 0.58)
  await paint()
  if (def.trees) for (const [name, items] of Object.entries(def.trees(w))) { w.trees.push({ tree: await loadTree(name, gl), items }); check() }

  report('Batching geometry', 0.7)
  await paint()
  w.terrain = buildTerrain(field, def.mask, def.height, createTerrainMaterial({ base: layers[0], alt: layers[1], rock: layers[2] }, def.ground))
  await paint(); check()
  const asphalt = await loadMaterial('asphalt'), gravel = await loadMaterial('gravel')
  w.roadGroup = new Group(); for (const r of w.roads) w.roadGroup.add(buildRoad(r, field, r.type === 'asphalt' ? asphalt : gravel))
  w.decalMesh = buildDecals(w.decals, w.groundAt)
  w.kitGroup = w.kit.build(lib)
  w.rockGroup = buildRocks(w.rocks, lib[def.rockMaterial ?? 'rockBrown'], rnd, w.kit.colliders)
  for (const p of w.piles) addPile(w, p)

  report('Starting physics', 0.84)
  await paint()
  const ph = w.physics = new PhysicsWorld(field)
  for (const c of w.kit.colliders) ph.addStatic(c)
  for (const t of w.trees) for (const i of t.items) if (t.tree.height > 3) ph.addStatic({ type: 'cyl', p: [i.x, i.y + 2, i.z], r: 0.022 * t.tree.height * i.s, h: 5 })
  for (const t of w.trimesh) ph.addTrimesh(t.pos, t.idx)
  for (const p of w.props) ph.addProp(p)
  const [tx, tz, ty] = def.truck
  ph.addTruck([tx, field.at(tx, tz), tz], ty, carGeometry('pickup').dim)
  for (let i = 0; i < 40; i++) ph.step(1 / 60)              // let everything settle
  check()
  report('Compiling shaders', 0.92)
  await paint()
  return w
}

/** Conical stockpile of loose material with a natural angle of repose. */
function addPile(w, { x, z, r, h, mat = 'ore', lx = 1 }) {
  const c = new ConeGeometry(1, 1, 72, 22, true); c.deleteAttribute('uv'); c.deleteAttribute('normal')
  const g = mergeVertices(c, 1e-3), p = g.attributes.position, n = w.noise
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), q = Math.min(1, t * 1.04), wob = 1 + n.fbm(Math.cos(a) * 2 + x, Math.sin(a) * 2 + z, 3) * 0.22
    const X = Math.cos(a) * r * q * wob * lx, Z = Math.sin(a) * r * q * wob, gy = w.field.at(x + X, z + Z)
    const y = h * (1 - Math.sqrt(q * q + 0.004)) + n.fbm(X * 0.35 + x, Z * 0.35, 4) * 0.7 * Math.min(1, (1 - q) * 5 + 0.05)
    p.setXYZ(i, x + X, gy + Math.max(q > 0.97 ? -0.4 : 0, y), z + Z)
  }
  g.computeVertexNormals()
  const m = new Mesh(g, w.lib[mat]); m.castShadow = m.receiveShadow = true
  w.extra.add(m)
  w.trimesh.push({ pos: new Float32Array(p.array), idx: new Uint32Array(g.index.array) })
}

export function disposeWorld(w) {
  if (!w) return
  for (const g of [w.kitGroup, w.rockGroup]) g?.children.forEach(m => m.dispose())       // shapes and materials are shared
  w.roadGroup?.children.forEach(m => m.geometry.dispose())
  w.extra?.traverse(o => { if (o.userData.own !== false) o.geometry?.dispose() })
  w.decalMesh?.geometry.dispose(); w.decalMesh?.material.dispose()
  w.physics?.dispose()
}
