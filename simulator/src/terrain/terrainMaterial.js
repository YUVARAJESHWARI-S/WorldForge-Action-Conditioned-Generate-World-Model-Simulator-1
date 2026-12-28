import { MeshStandardMaterial, Vector3, Vector4, Color } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

/**
 * Three scanned layers (base, alt, rock) blended by slope, a painted mask and noise.
 * Steep rock is projected from the sides so that cliffs do not stretch. Each layer is read at
 * two scales to hide tiling.
 */
export function createTerrainMaterial(layers, g) {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 })
  const { base, alt, rock } = layers
  const u = {
    tB: { value: base.c }, nB: { value: base.n }, tA: { value: alt.c }, nA: { value: alt.n }, tR: { value: rock.c }, nR: { value: rock.n },
    uScale: { value: new Vector4(1 / g.scale[0], 1 / g.scale[1], 1 / g.scale[2], 0) },
    uTB: { value: new Color(...g.tint[0]) }, uTA: { value: new Color(...g.tint[1]) }, uTR: { value: new Color(...g.tint[2]) },
    uSlope: { value: new Vector3(g.slope[0], g.slope[1], g.snow ?? 1e5) },
    uStrata: { value: g.strata ?? 0 },
  }
  m.defines = { ...m.defines, WF_GROUND: (g.puddles ?? 1).toFixed(2) }
  return patch(m, 'terrain' + (g.puddles ?? 1), s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = after(s.vertexShader, 'common', 'attribute float aAlt; varying float vAlt; varying vec3 vWN; varying vec3 vWP;')
    s.vertexShader = after(s.vertexShader, 'begin_vertex', 'vAlt = aAlt; vWN = normal; vWP = (modelMatrix * vec4(position,1.)).xyz;')
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + /* glsl */`
      varying float vAlt; varying vec3 vWN; varying vec3 vWP;
      uniform sampler2D tB,nB,tA,nA,tR,nR; uniform vec4 uScale; uniform vec3 uTB,uTA,uTR,uSlope; uniform float uStrata;
      struct Lay { vec3 c; vec3 n; float r; };
      Lay lay( sampler2D tc, sampler2D tn, vec2 uv, vec2 dx, vec2 dy ) {
        Lay l; vec3 a = textureGrad( tc, uv, dx, dy ).rgb; vec3 b = textureGrad( tc, uv.yx * .137 + .31, dx.yx * .137, dy.yx * .137 ).rgb;
        l.c = a * mix( vec3( 1. ), b / max( dot( b, vec3( .333 ) ) , .02 ) * .5 + clamp( dot( b, vec3( 1.1 ) ), .3, .62 ), .55 );
        vec3 n = textureGrad( tn, uv, dx, dy ).rgb; l.n = vec3( n.xy * 2. - 1., n.b ); l.r = n.b; return l; }
    `)
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      vec3 gN = normalize( vWN ); vec3 wN = gN; float tRough = 1.;
      {
        vec2 p = vec2( vWP.x, -vWP.z ), dx = dFdx( p ), dy = dFdy( p );
        vec3 mac = texture2D( uNoise, vWP.xz * .0043 ).rgb; vec3 mid = texture2D( uNoise, vWP.zx * .037 ).rgb;
        float wr = smoothstep( uSlope.x, uSlope.y, 1. - gN.y + ( mid.g - .5 ) * .22 );
        float wa = smoothstep( .38, .62, vAlt + ( mid.r - .5 ) * .55 + ( mid.b - .5 ) * .35 );
        vec3 col = vec3( 0. ); vec2 nn = vec2( 0. ); vec3 side = vec3( 0. ); float rr = 0.;
        float wb = ( 1. - wr ) * ( 1. - wa ); wa *= 1. - wr;
        if ( wb > .01 ) { Lay l = lay( tB, nB, p * uScale.x, dx * uScale.x, dy * uScale.x ); col += wb * l.c * uTB; nn += wb * l.n.xy; rr += wb * l.r; }
        if ( wa > .01 ) { Lay l = lay( tA, nA, p * uScale.y, dx * uScale.y, dy * uScale.y ); col += wa * l.c * uTA; nn += wa * l.n.xy; rr += wa * l.r; }
        if ( wr > .01 ) {
          vec3 q = vWP * uScale.z, qx = dFdx( q ), qy = dFdy( q ); vec3 w = pow( abs( gN ), vec3( 5. ) ); w /= w.x + w.y + w.z;
          vec3 rc = vec3( 0. ); float r2 = 0.;
          if ( w.y > .02 ) { Lay l = lay( tR, nR, vec2( q.x, -q.z ), vec2( qx.x, -qx.z ), vec2( qy.x, -qy.z ) ); rc += w.y * l.c; r2 += w.y * l.r; side += w.y * vec3( l.n.x, 0., -l.n.y ); }
          if ( w.x > .02 ) { Lay l = lay( tR, nR, q.zy, qx.zy, qy.zy ); rc += w.x * l.c; r2 += w.x * l.r; side += w.x * vec3( 0., l.n.y, l.n.x ); }
          if ( w.z > .02 ) { Lay l = lay( tR, nR, q.xy, qx.xy, qy.xy ); rc += w.z * l.c; r2 += w.z * l.r; side += w.z * vec3( l.n.x, l.n.y, 0. ); }
          float band = vnoise( vec2( vWP.y * .55 + mac.r * 5., mac.g * 3. ) ) * .6 + vnoise( vec2( vWP.y * 2.3 + mid.r * 2., 4. ) ) * .4;
          rc *= mix( 1., .5 + band, uStrata );
          col += wr * rc * uTR; rr += wr * r2;
        }
        col *= .72 + .56 * mac.g;
        float sn = smoothstep( uSlope.z, uSlope.z + 45., vWP.y + ( mac.r - .5 ) * 90. ) * smoothstep( .45, .72, gN.y + ( mid.g - .5 ) * .25 );
        col = mix( col, vec3( .82, .86, .92 ), sn ); rr = mix( rr, .55, sn );
        float fade = 1. / ( 1. + length( vWP - cameraPosition ) * .012 );
        wN = normalize( gN + ( vec3( nn.x, 0., -nn.y ) + side * wr * 1.4 ) * ( .35 + .65 * fade ) * ( 1. - .7 * sn ) );
        diffuseColor.rgb = col; tRough = clamp( rr, .3, 1. );
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( mat3( viewMatrix ) * wN );\n#include <normal_fragment_maps>')
  })
}
