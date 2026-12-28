import { TextureLoader, RepeatWrapping, SRGBColorSpace, NoColorSpace, EquirectangularReflectionMapping, LinearFilter } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const cache = new Map()
const loader = new TextureLoader()
const hdr = new HDRLoader()
const base = `${import.meta.env.BASE_URL}assets/`

const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key) }

const tex = (file, srgb) => once(file, () => loader.loadAsync(`${base}textures/${file}.webp`).then(t => {
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  t.anisotropy = 4
  return t
}))

/** Resolves to { c, n }: albedo and packed normal.xy + roughness. */
export const loadMaterial = async name => {
  const [c, n] = await Promise.all([tex(`${name}_c`, true), tex(`${name}_n`, false)])
  return { c, n }
}
export const loadNoise = () => tex('noise', false)
export const loadWater = () => tex('water_n', false)
export const loadHDRI = name => once(`hdr:${name}`, () => hdr.loadAsync(`${base}hdri/${name}.hdr`).then(t => {
  t.mapping = EquirectangularReflectionMapping
  t.wrapS = RepeatWrapping
  t.minFilter = t.magFilter = LinearFilter
  return t
}))

export async function setAnisotropy(v) {
  for (const p of cache.values()) { const t = await p; if (t.anisotropy !== v && !t.isDataTexture) { t.anisotropy = v; t.needsUpdate = true } }
}
