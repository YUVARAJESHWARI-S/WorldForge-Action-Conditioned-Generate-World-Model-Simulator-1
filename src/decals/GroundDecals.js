import { InstancedMesh, PlaneGeometry, MeshStandardMaterial, Matrix4, Quaternion, Vector3, InstancedBufferAttribute } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

/** Oil stains (0), potholes and patches (1), blown dust (2) and cracks (3) projected on flat ground. */
export function buildDecals(list, groundAt) {
  if (!list.length) return null
  const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const m = patch(new MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 'decal', s => {
    s.vertexShader = after(s.vertexShader, 'common', 'attribute vec2 aT; varying vec2 vT; varying vec2 vQ;'); s.vertexShader = after(s.vertexShader, 'begin_vertex', 'vT = aT; vQ = uv;')
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'varying vec2 vT; varying vec2 vQ;')
    s.fragmentShader = after(s.fragmentShader, 'map_fragment', /* glsl */`
      float dr = .9; { vec2 q = vQ - .5; float r = length( q ) * 2.; vec3 n = texture2D( uNoise, vQ * .5 + vT.y ).rgb, n2 = texture2D( uNoise, vQ * 2.3 + vT.y ).rgb; float a = 0.; vec3 c = vec3( .02 );
        if ( vT.x < .5 ) { a = smoothstep( .95, .1, r + ( n.r - .5 ) * 1.6 ) * ( .35 + .5 * n2.g ); c = vec3( .016, .015, .014 ); dr = .38; }
        else if ( vT.x < 1.5 ) { vec2 b = abs( q ) * 2.; float e = max( b.x, b.y ) + ( n2.g - .5 ) * .16 + ( n.r - .5 ) * .2; a = smoothstep( .86, .80, e ) * .85; c = vec3( .028, .028, .03 ) * ( .7 + .8 * n2.b ); a = max( a, smoothstep( .05, .0, abs( e - .84 ) ) * .9 ); }
        else if ( vT.x < 2.5 ) { a = smoothstep( 1., .2, r + ( n.g - .5 ) * 1.7 ) * .75 * ( .4 + n2.b ); c = uDustColor * .85; }
        else { float w = abs( n.g - .5 ) + abs( n2.r - .5 ) * .12; a = smoothstep( .03, .008, w ) * smoothstep( 1., .6, r ) * .9; }
        diffuseColor = vec4( c, a * ( 1. - uWet * .4 * step( 1.5, vT.x ) * step( vT.x, 2.5 ) ) ); }`)
    s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = dr;')
  })
  const mesh = new InstancedMesh(g, m, list.length), t = new Float32Array(list.length * 2), q = new Quaternion(), up = new Vector3(0, 1, 0)
  list.forEach((d, i) => { q.setFromAxisAngle(up, d.r ?? 0); mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(d.x, groundAt(d.x, d.z) + 0.03, d.z), q, new Vector3(d.w, 1, d.l ?? d.w))); t.set([d.t, (i * 0.377) % 1], i * 2) })
  g.setAttribute('aT', new InstancedBufferAttribute(t, 2))
  mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.computeBoundingSphere()
  return mesh
}
