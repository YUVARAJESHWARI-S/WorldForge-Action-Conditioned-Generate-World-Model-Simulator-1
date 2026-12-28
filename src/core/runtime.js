import { Vector3, Color } from 'three'

/** Per-frame mutable state. Kept outside React so that 60 updates a second never re-render the UI. */
export const runtime = {
  world: null,                     // the built world (see environments/buildWorld.js)
  pos: new Vector3(),              // player feet (or truck) position
  vel: new Vector3(),
  yaw: 0, pitch: 0,
  grounded: false,
  driving: false,
  speed: 0,
  look: new Vector3(0, 0, -1),
  target: null,                    // what the E key would act on
  sunDir: new Vector3(0, 1, 0),    // towards the sun
  lightDir: new Vector3(0, 1, 0),  // towards whichever of sun/moon is lighting the scene
  sunColor: new Color(), skyColor: new Color(),
  night: 0,
  wx: { cloud: 0.2, fog: 1, rain: 0, wet: 0, wind: 0.3, dust: 0, storm: 0 }, // smoothed weather
  flash: 0,                        // lightning
  fps: 0, frameMs: 0, dprScale: 1,
  action: null,                    // current action vector (see ai/actionVector.js)
  puffs: null, skids: null,        // set by the particle and decal systems
  clock: 0,                        // simulated seconds
  freeze: false,                   // ?freeze: hold the simulation still
}
