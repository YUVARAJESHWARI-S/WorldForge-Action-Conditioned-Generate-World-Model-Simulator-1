import { useMemo, useEffect } from 'react'
import { BufferGeometry, BufferAttribute, MeshStandardMaterial, Mesh, DynamicDrawUsage, Vector3 } from 'three'
import { patch, after } from '../shaders/global.js'
import { runtime } from '../core/runtime.js'

const MAX = 1400
/**
 * Tyre marks: a ring buffer of ground-hugging quads. Driving adds to it live, and each world
 * lays some old marks on its roads at load time through the same code.
 */
export function SkidMarks({ world }) {
  const s = useMemo(() => {
    const g = new BufferGeometry(), pos = new BufferAttribute(new Float32Array(MAX * 12), 3), nor = new BufferAttribute(new Float32Array(MAX * 12), 3), uv = new BufferAttribute(new Float32Array(MAX * 12), 3)
    for (const a of [pos, nor, uv]) a.setUsage(DynamicDrawUsage)
    const idx = new Uint16Array(MAX * 6)
    for (let i = 0; i < MAX; i++) idx.set([0, 1, 2, 1, 3, 2].map(k => i * 4 + k), i * 6)
    g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('aM', uv); g.setIndex(new BufferAttribute(idx, 1))
    const m = patch(new MeshStandardMaterial({ color: 0x0b0a09, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 'skid', sh => {
      sh.vertexShader = after(sh.vertexShader, 'common', 'attribute vec3 aM; varying vec3 vM;'); sh.vertexShader = after(sh.vertexShader, 'begin_vertex', 'vM = aM;')
      sh.fragmentShader = after(sh.fragmentShader, 'fog_pars_fragment', 'varying vec3 vM;')
      sh.fragmentShader = after(sh.fragmentShader, 'map_fragment', /* glsl */`
        { float x = abs( vM.x ); vec3 n = texture2D( uNoise, vec2( vM.x * .12, vM.y * .35 ) ).rgb; float groove = smoothstep( .04, .09, abs( fract( vM.x * 2. + .5 ) - .5 ) );
          diffuseColor.a = vM.z * smoothstep( 1., .82, x ) * ( .45 + .55 * groove ) * smoothstep( .28, .62, n.b * .5 + n.g * .5 + vM.z * .22 ); }`)
    })
    const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 2
    let head = 0, total = 0
    const last = {}, a = new Vector3(), b = new Vector3(), side = new Vector3()
    const lift = i => { delete last[i] }
    const mark = (i, p, n, right, alpha, half = 0.12) => {
      const L = last[i]
      side.copy(right).addScaledVector(n, -right.dot(n)).normalize().multiplyScalar(half)
      a.set(p.x + n.x * 0.022, p.y + n.y * 0.022, p.z + n.z * 0.022)
      if (L) {
        const d = L.c.distanceTo(a)
        if (d < 0.22) return
        if (d < 3) {
          const o = head * 4
          b.copy(a).sub(side); const c = a.clone().add(side), v = L.v + d
          pos.setXYZ(o, L.l.x, L.l.y, L.l.z); pos.setXYZ(o + 1, L.r.x, L.r.y, L.r.z); pos.setXYZ(o + 2, b.x, b.y, b.z); pos.setXYZ(o + 3, c.x, c.y, c.z)
          for (let k = 0; k < 4; k++) nor.setXYZ(o + k, n.x, n.y, n.z)
          uv.setXYZ(o, -1, L.v, L.a); uv.setXYZ(o + 1, 1, L.v, L.a); uv.setXYZ(o + 2, -1, v, alpha); uv.setXYZ(o + 3, 1, v, alpha)
          pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true; head = (head + 1) % MAX; total++
          last[i] = { c: a.clone(), l: b.clone(), r: c, v, a: alpha }
          return
        }
      }
      last[i] = { c: a.clone(), l: a.clone().sub(side), r: a.clone().add(side), v: Math.random() * 50, a: 0 }
    }
    return { mesh, mark, lift, count: () => total }
  }, [world]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    runtime.skids = s
    const n = new Vector3(), r = new Vector3()
    world.oldSkids.forEach((path, k) => {
      const L = path.length
      path.forEach(([x, z], i) => {
        const [px, pz] = path[Math.max(0, i - 1)], [qx, qz] = path[Math.min(L - 1, i + 1)], h = Math.hypot(qx - px, qz - pz) || 1, sx = -(qz - pz) / h, sz = (qx - px) / h
        for (const w of [-1, 1]) {
          const X = x + sx * 0.8 * w, Z = z + sz * 0.8 * w, N = world.field.normal(X, Z)
          s.mark(`o${k}${w}`, { x: X, y: world.groundAt(X, Z), z: Z }, n.set(...N), r.set(sx, 0, sz), 0.75 * Math.sin(Math.PI * Math.min(1, i / L + 0.12)))
        }
      })
    })
    return () => { runtime.skids = null; s.mesh.geometry.dispose(); s.mesh.material.dispose() }
  }, [s, world])
  return <primitive object={s.mesh} />
}
