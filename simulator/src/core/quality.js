// Every value here is read by a renderer system; changing the preset in the UI applies live.
export const QUALITY = {
  low: {
    dpr: 0.8, shadow: 1024, shadowRange: 55, ao: false, bloom: true, smaa: false, grass: 9000, grassRadius: 20,
    treeNear: 28, detail: 70, smokeSteps: 10, smokeLight: 0, rain: 1500, motes: 250, lamps: 2, anisotropy: 2, wheels: 10, lod: 0.6,
  },
  medium: {
    dpr: 1, shadow: 2048, shadowRange: 75, ao: 'Performance', bloom: true, smaa: true, grass: 34000, grassRadius: 32,
    treeNear: 48, detail: 140, smokeSteps: 22, smokeLight: 2, rain: 4000, motes: 700, lamps: 4, anisotropy: 4, wheels: 18, lod: 1,
  },
  ultra: {
    dpr: 1.5, shadow: 4096, shadowRange: 110, ao: 'High', bloom: true, smaa: true, grass: 110000, grassRadius: 52,
    treeNear: 95, detail: 320, smokeSteps: 44, smokeLight: 4, rain: 9000, motes: 1600, lamps: 8, anisotropy: 16, wheels: 24, lod: 1.8,
  },
}
