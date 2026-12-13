// key, sign text, colour, height. Three columns east of the main road.
export const PLACES = [
  ['mall', 'CITY MALL', '#3d7ea6', 12], ['bus stand', 'BUS STAND', '#c9b458', 4], ['auto stand', 'AUTO STAND', '#d9a406', 3],
  ['hospital', 'GOVT HOSPITAL', '#f4f4f4', 11], ['school', 'SCHOOL', '#e0a15c', 6], ['college', 'ARTS COLLEGE', '#a8432f', 8],
  ['church', 'CHURCH', '#efe6d2', 7], ['mosque', 'MOSQUE', '#8fc3a4', 6], ['police', 'POLICE STATION', '#b5651d', 5],
  ['fire', 'FIRE STATION', '#c62828', 6], ['bank', 'BANK', '#7a8b99', 8], ['cinema', 'CINEMA THEATRE', '#6a3d9a', 9],
  ['market', 'VEGETABLE MARKET', '#4f8a3c', 3], ['hotel', 'HOTEL SARAVANA MESS', '#d35400', 6], ['petrol', 'PETROL BUNK', '#1565c0', 3],
  ['park', 'PARK', '#3c7a32', 1], ['it park', 'IT PARK', '#5aa6c4', 20], ['library', 'LIBRARY', '#9c7b5a', 6],
  ['stadium', 'CRICKET STADIUM', '#d8d8d8', 4], ['post office', 'POST OFFICE', '#b71c1c', 5], ['metro', 'METRO STATION', '#90a4ae', 4],
].map(([key, sign, color, h], i) => ({ key, sign, color, h, x: 100 + (i % 3) * 18, z: Math.floor(i / 3) * 18 - 54 }))
export const findPlace = t => [...PLACES].sort((a, b) => b.key.length - a.key.length).find(p => new RegExp(`\\b${p.key.replace(' ', ' ?')}\\b`).test(t))
