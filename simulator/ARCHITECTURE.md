# Architecture

```
src/
  components/    menu, loading screen, HUD, pause panel
  environments/  industrial, nature, city, desert (one lazy chunk each), builder, shared parts
  terrain/       height field, LOD chunks, layered material, roads, water
  materials/     weathered surfaces, glass facades, rock
  shaders/       shared uniforms, fog, wetness, noise
  kit/           instanced construction kit
  vegetation/    trees with impostors, GPU grass, rocks
  lighting/      sky, weather, HDRI lighting, shadows, lamps
  particles/     rain, dust, leaves, sparks, ray-marched smoke
  decals/        skid marks, stains, cracks
  postfx/        motion blur, colour grade, effect chain
  physics/ player/ camera/ vehicles/
  ai/            action vector, recorder, model client, WebRTC client
server/          Express API
ai/              PyTorch world model, trainer, model service
```

Only one world exists at a time. `buildWorld.js` samples the height function into a grid that rendering, physics, grass and placement all share, so what you see is what you walk on. Seeds are fixed, so every object is in the same place on every visit.

## Requested techniques

| Technique | Where |
|---|---|
| Photogrammetry | Scanned CC0 surfaces, `terrainMaterial.js`, `createRock` |
| High-poly models, LOD | `Kit.js` assemblies, `carGeometry.js`; terrain has 4 levels, rocks 2, trees geometry and impostor |
| Ridged noise | `Noise.ridged` (ridged multifractal), used by every world |
| HDRI lighting | `Lighting.jsx`: three HDRIs blended by sun height, re-filtered with PMREM |
| Shadow maps | Texel-snapped sun shadow, plus N8AO for contact shadows on Medium and Ultra |
| Edge wear | `weathered.js`: distance to the real edge of each instance drives chips, rust, dust and bevels |
| Volumetric smoke | `VolumetricSmoke.jsx`: ray-marched 3D noise with self-shadowing |
| Skid decals | `SkidMarks.jsx` (live), `GroundDecals.js` |
| Instanced particles | `AmbientParticles.jsx`, `Emitters.jsx`: motion computed on the GPU |
| Motion blur, grade | `postfx/`: camera reprojection blur, ACES, split toning, optional autofocus depth of field |

## AI path

```
renderer -> Recorder (frame, action, pose) -> POST /api/sessions -> ai/train.py -> checkpoint
client -> POST /api/ai/predict -> Express -> ai/service.py -> causal VAE + action DiT -> frames
```

| Part | State |
|---|---|
| Recorder, session API | Working |
| 3D causal VAE, action-conditioned DiT, rollout | Implemented and unit-tested; **untrained** |
| Trainer | Implemented; useful results need a GPU and hours of recordings |
| `/api/ai/predict` | Answers 503 until a trained checkpoint is loaded; never returns fake frames |
| WebRTC | Client class and signalling contract; server answers 501 |

The 12-number action vector is defined in `src/ai/actionVector.js` and `ai/worldforge_ai/actions.py`.
