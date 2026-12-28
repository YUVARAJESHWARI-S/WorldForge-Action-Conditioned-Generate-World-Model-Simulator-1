import { create } from 'zustand'

const KEY = 'worldforge.settings.v1'
const defaults = { quality: 'medium', adaptive: true, fov: 70, sensitivity: 1, invertY: false, motionBlur: true, dof: false, bob: true, hud: true, dayLength: 0 }
let saved = {}
try { saved = JSON.parse(localStorage.getItem(KEY)) || {} } catch { /* storage blocked: use defaults */ }

export const useStore = create((set, get) => ({
  phase: 'menu',            // menu | loading | playing | paused
  env: null,
  progress: { label: '', value: 0 },
  error: null,
  time: 15.5,               // hours
  weather: 'clear',
  settings: { ...defaults, ...saved },
  stats: { fps: 0, ms: 0, calls: 0, tris: 0, scale: 1 },
  prompt: null,             // interaction hint
  driving: false,
  power: true,              // each world's main switch (conveyors, campfire, street lights, beacon)
  recording: false,
  notice: null,

  set,
  setSetting: patch => {
    const settings = { ...get().settings, ...patch }
    try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* ignore */ }
    set({ settings })
  },
  enter: env => set({ env, phase: 'loading', error: null, power: true, driving: false, prompt: null, progress: { label: 'Preparing', value: 0 } }),
  notify: text => {
    set({ notice: text })
    clearTimeout(get()._n)
    set({ _n: setTimeout(() => set({ notice: null }), 3200) })
  },
}))
