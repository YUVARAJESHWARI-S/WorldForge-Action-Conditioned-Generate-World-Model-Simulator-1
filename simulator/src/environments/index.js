// Each world is its own code-split chunk, downloaded when it is first opened.
export const ENVIRONMENTS = [
  { id: 'industrial', name: 'Industrial', place: 'Open-cast mine and processing plant', load: () => import('./industrial/index.jsx') },
  { id: 'nature', name: 'Wilderness', place: 'River valley, forest and high ridges', load: () => import('./nature/index.jsx') },
  { id: 'city', name: 'City', place: 'Downtown towers and live traffic', load: () => import('./city/index.jsx') },
  { id: 'desert', name: 'Desert', place: 'Dune sea, sandstone mesas and an outpost', load: () => import('./desert/index.jsx') },
]
