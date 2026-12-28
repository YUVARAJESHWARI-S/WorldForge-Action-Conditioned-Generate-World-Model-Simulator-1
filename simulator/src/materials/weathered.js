import { MeshStandardMaterial, MeshPhysicalMaterial, Color, DoubleSide } from 'three'
import { patch, after, GLSL_NOISE } from '../shaders/global.js'

/**
 * Surface coordinates for unit boxes and cylinders scaled by their instance matrix.
 * vUv0 is in metres and centred on the face; vHalf is the face half-size. That lets one shader
 * find the true distance to every edge of every instance, for edge wear and bevel shading.
 */
const VERT_PARS = /* glsl */`
varying vec2 vUv0; varying vec2 vHalf; varying vec4 vSeed; varying vec3 vWorldN; varying float vCap;
attribute float aRound;
`
const VERT = /* glsl */`
#ifdef USE_INSTANCING
  mat4 wfIM = instanceMatrix;
#else
  mat4 wfIM = mat4( 1. );
#endif
  vec3 sc = vec3( length( wfIM[0].xyz ), length( wfIM[1].xyz ), length( wfIM[2].xyz ) );
  vec3 lp = position * sc; vec3 an = abs( normal ); vCap = 0.;
  if ( aRound > .5 ) {
    if ( an.y > .9 ) { vUv0 = lp.xz; vHalf = vec2( 1e3 ); vCap = length( lp.xz ) ; }
    else { vUv0 = vec2( uv.x * 6.2832 * sc.x, lp.y ); vHalf = vec2( 1e3, .5 * sc.y ); }
  } else if ( an.x > an.y && an.x > an.z ) { vUv0 = vec2( -sign( normal.x ) * lp.z, lp.y ); vHalf = .5 * sc.zy; }
  else if ( an.y > an.z ) { vUv0 = vec2( lp.x, -sign( normal.y ) * lp.z ); vHalf = .5 * sc.xz; }
  else { vUv0 = vec2( sign( normal.z ) * lp.x, lp.y ); vHalf = .5 * sc.xy; }
  vSeed = fract( sin( vec4( dot( wfIM[3].xyz, vec3( 12.99, 78.23, 37.72 ) ), dot( wfIM[3].xyz, vec3( 39.35, 11.14, 83.16 ) ), dot( wfIM[3].xyz, vec3( 73.16, 52.24, 9.15 ) ), dot( sc, vec3( 3.7, 9.2, 5.1 ) ) ) ) * 4375.85 );
  vWorldN = normalize( mat3( modelMatrix ) * mat3( wfIM ) * ( normal / ( sc * sc ) ) );
`
const FRAG_PARS = GLSL_NOISE + /* glsl */`
varying vec2 vUv0; varying vec2 vHalf; varying vec4 vSeed; varying vec3 vWorldN; varying float vCap;
uniform sampler2D tC, tN; uniform vec4 uW1, uW2; uniform vec3 uRust, uBare; uniform float uJ;
mat3 surfTBN( vec3 eye, vec3 N, vec2 uv ) {
  vec3 q0 = dFdx( eye ), q1 = dFdy( eye ); vec2 s0 = dFdx( uv ), s1 = dFdy( uv );
  vec3 a = cross( q1, N ), b = cross( N, q0 ); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max( dot( T, T ), dot( B, B ) ); float k = d == 0. ? 0. : inversesqrt( d ); return mat3( T * k, B * k, N ); }
`

/** Presets: scale (m per tile), rust, edge wear, dust, streaks, metalness, base roughness. */
export const KINDS = {
  paving: { tex: 'concrete', lift: 1.75, scale: 4.2, rust: 0, edge: 0.4, dust: 0.12, streak: 0.2, metal: 0, rough: 1, bare: [0.6, 0.58, 0.55], normal: 0.8, joint: 1.5 },
  concrete: { tex: 'concrete', lift: 1.75, scale: 3.2, rust: 0, edge: 0.8, dust: 0.28, streak: 0.55, metal: 0, rough: 1, bare: [0.62, 0.6, 0.56], normal: 1 },
  paint: { tex: 'metal', scale: 1.6, rust: 0.34, edge: 1, dust: 0.45, streak: 0.5, metal: 0.05, rough: 1.1, bare: [0.45, 0.44, 0.43], normal: 0.35, lift: 2.2 },
  steel: { tex: 'metal', scale: 1.8, rust: 0.25, edge: 0.7, dust: 0.35, streak: 0.4, metal: 0.85, rough: 1.05, bare: [0.7, 0.7, 0.7], normal: 0.6, lift: 1.3 },
  rust: { tex: 'rock', scale: 1.4, rust: 1, edge: 0.9, dust: 0.3, streak: 0.6, metal: 0.35, rough: 1, bare: [0.5, 0.42, 0.36], normal: 0.8 },
  corrugated: { tex: 'corrugated', scale: 1.6, rust: 0.34, edge: 0.5, dust: 0.4, streak: 0.8, metal: 0.35, rough: 1, bare: [0.6, 0.6, 0.6], normal: 1, lift: 1.5 },
  wood: { tex: 'planks', scale: 2.2, rust: 0, edge: 0.5, dust: 0.35, streak: 0.4, metal: 0, rough: 1, bare: [0.5, 0.42, 0.33], normal: 1, lift: 1.5 },
  asphalt: { tex: 'asphalt', scale: 3.5, rust: 0, edge: 0.2, dust: 0.3, streak: 0, metal: 0, rough: 1, bare: [0.3, 0.3, 0.3], normal: 1 },
  rubber: { tex: 'asphalt', scale: 0.8, rust: 0, edge: 0.15, dust: 0.55, streak: 0, metal: 0, rough: 0.9, bare: [0.12, 0.12, 0.12], normal: 0.5, lift: 0.5 },
  stone: { tex: 'sandstone', scale: 3, rust: 0, edge: 0.9, dust: 0.5, streak: 0.4, metal: 0, rough: 1, bare: [0.72, 0.58, 0.42], normal: 1.2 },
}

export function createWeathered(kind, tex) {
  const k = KINDS[kind]
  const m = new MeshStandardMaterial({ metalness: k.metal, roughness: 1 })
  m.name = kind
  return patch(m, 'weathered', s => {
    Object.assign(s.uniforms, {
      tC: { value: tex.c }, tN: { value: tex.n },
      uJ: { value: k.joint ? 1 / k.joint : 0 }, uW1: { value: [k.rust, k.edge, k.dust, k.streak] }, uW2: { value: [1 / k.scale, k.rough, k.normal, k.lift ?? 1] },
      uRust: { value: new Color(0.17, 0.07, 0.03) }, uBare: { value: new Color(...k.bare) },
    })
    s.vertexShader = after(s.vertexShader, 'common', VERT_PARS)
    s.vertexShader = after(s.vertexShader, 'begin_vertex', VERT)
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', FRAG_PARS)
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      vec2 suv = vUv0 * uW2.x + vSeed.xy; vec3 tc = texture2D( tC, suv ).rgb * uW2.w; vec4 tn = texture2D( tN, suv );
      vec3 nA = texture2D( uNoise, vUv0 * .11 + vSeed.zw ).rgb, nB = texture2D( uNoise, vUv0 * .53 + vSeed.wx ).rgb;
      vec2 eg = vHalf - abs( vUv0 ); float ed = min( eg.x, eg.y );
      float small = min( 1., min( vHalf.x, vHalf.y ) * 6. );
      float wall = 1. - clamp( abs( vWorldN.y ) * 1.4, 0., 1. ), up = clamp( vWorldN.y, 0., 1. );
      float chip = nB.g * .6 + nA.b * .4;
      float wear = ( 1. - smoothstep( 0., .075 * small * uW1.y * chip * chip * 3.2 + .001, ed ) ) * uW1.y;
      float scr = smoothstep( .70, .78, texture2D( uNoise, vec2( vUv0.x * .9 + vUv0.y * .35, vUv0.y * .05 ) + vSeed.yz ).b ) * uW1.y * .35;
      float drip = texture2D( uNoise, vec2( vUv0.x * .55 + vSeed.x, vUv0.y * .022 + vSeed.y ) ).g;
      float streak = smoothstep( .5, .85, drip ) * wall * uW1.w;
      float rustM = clamp( smoothstep( .57, .74, nA.r * .55 + nB.r * .45 + ( 1. - smoothstep( 0., .5, ed ) ) * .13 ) + streak * .35, 0., 1. ) * uW1.x;
      float metalM = metalness, rk = tn.b * uW2.y;
      diffuseColor.rgb *= tc;
      #ifdef USE_COLOR
        diffuseColor.rgb *= vColor.rgb;
      #endif
      diffuseColor.rgb *= .84 + .32 * nA.g;
      diffuseColor.rgb = mix( diffuseColor.rgb, uBare * ( .7 + .6 * nB.b ), clamp( wear + scr, 0., 1. ) * .85 );
      if ( uW1.x > 0. ) { metalM = mix( metalM, .85, wear ); rk = mix( rk, .38, wear ); }
      vec3 rustC = mix( uRust, uRust * vec3( 2.6, 2.2, 1.6 ), nB.g );
      diffuseColor.rgb = mix( diffuseColor.rgb, rustC, rustM ); metalM *= 1. - .85 * rustM; rk = mix( rk, .95, rustM );
      diffuseColor.rgb *= 1. - .42 * streak;
      float grime = ( 1. - smoothstep( 0., .9, vUv0.y + vHalf.y ) ) * wall * step( .5, vHalf.y ) * ( .4 + nA.r );
      float dust = clamp( up * smoothstep( .25, .7, nA.g * .6 + nB.r * .4 ) + grime * .6, 0., 1. ) * uW1.z;
      diffuseColor.rgb = mix( diffuseColor.rgb, uDustColor * .8, dust ); metalM *= 1. - dust; rk = mix( rk, .95, dust );
      float seam = 0.;
      if ( uJ > 0. ) { vec2 jq = vUv0 * uJ, jw = fwidth( jq ) * .8 + .006, jf = abs( fract( jq ) - .5 ); seam = max( smoothstep( .5 - jw.x, .5, jf.x ), smoothstep( .5 - jw.y, .5, jf.y ) ) * clamp( .02 / max( jw.x, jw.y ), .2, 1. );
        diffuseColor.rgb *= ( .88 + .2 * hash12( floor( jq + .5 ) + vSeed.xy * 9. ) ) * ( 1. - .55 * seam ); }
      vec2 bev = sign( vUv0 ) * ( 1. - smoothstep( vec2( 0. ), vec2( .022 ) * small + .002, eg ) );
    `)
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rk * roughness, .12, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp( metalM, 0., 1. );')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { mat3 tb = surfTBN( -vViewPosition, normal, vUv0 ); vec2 nn = ( tn.xy * 2. - 1. ) * uW2.z * ( 1. - .5 * dust ) + bev * .75;
          normal = normalize( tb * vec3( nn, 1. ) ); }
        #include <normal_fragment_maps>`)
  })
}

/** Lamps and signs: glow follows night, except for colours flagged as always on. */
export function createLight() {
  const m = new MeshStandardMaterial({ roughness: 0.4, color: 0xffffff })
  return patch(m, 'lamp', s => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
      { vec3 c = vec3( 1. );
      #ifdef USE_COLOR
        c = vColor.rgb;
      #endif
      bool always = max( c.r, max( c.g, c.b ) ) > 1.01; totalEmissiveRadiance += always ? c * mix( 1.1, 2.2, uNight ) : c * mix( .15, 7., uNight ); }`)
  })
}

/** Dark tinted glazing for cabins, sheds and vehicles. */
export const createGlass = () => new MeshPhysicalMaterial({ color: 0x1b2529, metalness: 0.35, roughness: 0.05, envMapIntensity: 2, clearcoat: 1, clearcoatRoughness: 0.03 })

/** Chain-link / grating: alpha pattern in metres. */
export function createMesh() {
  const m = new MeshStandardMaterial({ color: 0x8b8f90, metalness: 0.7, roughness: 0.5, side: DoubleSide, alphaTest: 0.5 })
  return patch(m, 'mesh', s => {
    s.vertexShader = after(s.vertexShader, 'common', VERT_PARS)
    s.vertexShader = after(s.vertexShader, 'begin_vertex', VERT)
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', 'varying vec2 vUv0;')
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', /* glsl */`
      { vec2 q = vec2( vUv0.x + vUv0.y, vUv0.x - vUv0.y ) * 9.; vec2 w = fwidth( q ); vec2 f = abs( fract( q ) - .5 );
        float line = max( smoothstep( .40 - w.x, .40 + w.x, f.x ), smoothstep( .40 - w.y, .40 + w.y, f.y ) );
        if ( max( w.x, w.y ) > .5 ) line = step( .62, hash12b( gl_FragCoord.xy ) );
        if ( line < .5 ) discard; }`)
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'float hash12b( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }\nvoid main() {')
  })
}

/** Painted road marking: thin box whose paint has worn through to the asphalt. */
export function createMarking() {
  const m = new MeshStandardMaterial({ roughness: 0.75, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return patch(m, 'marking', s => {
    s.vertexShader = after(s.vertexShader, 'common', VERT_PARS)
    s.vertexShader = after(s.vertexShader, 'begin_vertex', VERT)
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', 'varying vec2 vUv0; varying vec4 vSeed;')
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', /* glsl */`
      { vec3 n = texture2D( uNoise, vUv0 * .35 + vSeed.xy ).rgb; float w = n.b * .55 + n.g * .45; if ( w > .63 ) discard; diffuseColor.rgb *= .55 + .6 * n.r; }`)
  })
}

/**
 * High-rise facade. Each instance picks one of four systems (curtain wall, punched concrete,
 * vertical fins, ribbon windows). Windows have interior-mapped rooms and light up at night.
 */
export function createFacade(tex) {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1.15 })
  return patch(m, 'facade', s => {
    Object.assign(s.uniforms, { tC: { value: tex.c }, tN: { value: tex.n }, uW1: { value: [0, 0, 0, 0] }, uW2: { value: [1, 1, 1, 1] }, uRust: { value: new Color() }, uBare: { value: new Color() } })
    s.vertexShader = after(s.vertexShader, 'common', VERT_PARS)
    s.vertexShader = after(s.vertexShader, 'begin_vertex', VERT)
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', FRAG_PARS)
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      float metalM = 0., rk = .8; vec3 emi = vec3( 0. ); vec2 bump = vec2( 0. );
      vec3 tint = vec3( .8 );
      #ifdef USE_COLOR
        tint = vColor.rgb;
      #endif
      vec3 nA = texture2D( uNoise, vUv0 * .02 + vSeed.zw ).rgb;
      vec3 con = texture2D( tC, vUv0 * .22 + vSeed.xy ).rgb * 1.7;
      float drip = texture2D( uNoise, vec2( vUv0.x * .25 + vSeed.x, vUv0.y * .008 ) ).g;
      if ( abs( vWorldN.y ) > .5 ) { diffuseColor.rgb = con * .55; }
      else {
        float st = floor( vSeed.x * 4. );
        vec2 cs = st < .5 ? vec2( 1.5, 3.7 ) : st < 1.5 ? vec2( 3.1, 3.4 ) : st < 2.5 ? vec2( 1.9, 3.8 ) : vec2( 4.2, 3.6 );
        vec2 q = ( vUv0 + vHalf ); float nx = max( 1., floor( 2. * vHalf.x / cs.x ) ); cs.x = 2. * vHalf.x / nx;
        vec2 cell = floor( q / cs ), f = q / cs - cell; vec2 fm = f * cs;
        vec2 lo = st < .5 ? vec2( .035, .9 ) : st < 1.5 ? vec2( .55, .95 ) : st < 2.5 ? vec2( .32, .12 ) : vec2( .05, 1.35 );
        vec2 hi = st < .5 ? vec2( .035, .05 ) : st < 1.5 ? vec2( .55, .45 ) : st < 2.5 ? vec2( .32, .12 ) : vec2( .05, .25 );
        vec2 aa = fwidth( q ) * .7 + .008;
        vec2 e0 = smoothstep( lo - aa, lo + aa, fm ), e1 = smoothstep( hi - aa, hi + aa, cs - fm );
        float win = e0.x * e0.y * e1.x * e1.y;
        // frame and spandrel
        bool glassSpan = st < .5;
        vec3 wallC = glassSpan ? tint * vec3( .10, .12, .14 ) : st > 1.5 && st < 2.5 ? tint * .62 : con * tint * 1.15;
        wallC *= 1. - .35 * smoothstep( .5, .8, drip );
        float wallM = glassSpan ? .35 : st > 1.5 && st < 2.5 ? .6 : 0., wallR = glassSpan ? .18 : st > 1.5 && st < 2.5 ? .4 : .82;
        // window: interior mapping
        float h = hash12( cell + floor( vSeed.zw * 91. ) ), h2 = hash12( cell * 1.7 + 4.1 );
        vec3 vN = normalize( vNormal ); mat3 tb = surfTBN( -vViewPosition, vN, vUv0 );
        vec3 rd = normalize( -vViewPosition ); vec3 r = vec3( dot( rd, tb[0] ), dot( rd, tb[1] ), -dot( rd, vN ) );
        r = vec3( r.xy, max( r.z, .06 ) );
        vec3 room = vec3( cs.x, cs.y, 5. ); vec3 ro = vec3( fm, 0. );
        vec3 tt = ( mix( vec3( 0. ), room, step( 0., r ) ) - ro ) / ( abs( r ) + 1e-4 ) * sign( r ); float th = min( tt.x, min( tt.y, tt.z ) );
        vec3 hp = ( ro + r * th ) / room; vec3 inner = mix( vec3( .55, .52, .47 ), vec3( .40, .43, .47 ), h2 );
        if ( th == tt.y ) inner = r.y > 0. ? vec3( .8 ) : vec3( .22, .2, .18 );
        else if ( th == tt.z ) inner *= .55 + .45 * step( .3, fract( hp.x * 3. + h * 5. ) );
        float lit = step( 1. - .36 * uNight * ( .4 + 1.1 * nA.r ), h );
        vec3 lampC = mix( vec3( 1., .74, .45 ), vec3( .75, .88, 1. ), step( .6, h2 ) );
        float blind = step( 1. - .7 * step( .72, h2 ) * h, f.y );
        vec3 inside = inner * ( .02 + .035 * ( 1. - hp.z ) );
        vec3 glassC = tint * vec3( .26, .34, .39 );
        float fre = pow( 1. - max( r.z, 0. ), 3. );
        vec3 dirt = vec3( 1. - .25 * smoothstep( .45, .8, drip ) );
        diffuseColor.rgb = mix( wallC, glassC + inside * .6 + blind * .045, win ) * dirt;
        metalM = mix( wallM, .78 * ( 1. - .25 * blind ), win ); rk = mix( wallR, .045 + .1 * nA.b * nA.b, win );
        emi = win * lit * lampC * inner * ( 1. - .65 * hp.z ) * ( blind > .5 ? .45 : 1. ) * .85 * ( .15 + h2 * h2 * 1.1 ) * ( 1. - .5 * fre );
        bump = ( hash22( cell + vSeed.xy * 50. ) - .5 ) * .022 * win;
        bump += ( vec2( e0.x * e1.x < .5 ? 0. : 0., 0. ) );
        bump += vec2( ( 1. - e0.x ) * e1.x * smoothstep( lo.x - .12, lo.x, fm.x ) - e0.x * ( 1. - e1.x ) * smoothstep( hi.x - .12, hi.x, cs.x - fm.x ), 0. ) * -.6;
      }
      vec4 tn = texture2D( tN, vUv0 * .22 + vSeed.xy );
    `)
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rk, .03, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += emi;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { mat3 tb2 = surfTBN( -vViewPosition, normal, vUv0 ); normal = normalize( tb2 * vec3( bump + ( tn.xy * 2. - 1. ) * .4 * step( .5, rk ), 1. ) ); }
        #include <normal_fragment_maps>`)
  })
}

/** Scanned rock wrapped on displaced boulders, projected in object space. */
export function createRock(tex, { scale = 2.4, tint = [1, 1, 1], strata = 0, moss = 0, dust = 1 } = {}) {
  const m = new MeshStandardMaterial({ roughness: 1 })
  return patch(m, 'rock', s => {
    Object.assign(s.uniforms, { tC: { value: tex.c }, tN: { value: tex.n }, uR: { value: [1 / scale, strata, moss, dust] }, uTint: { value: new Color(...tint) } })
    s.vertexShader = after(s.vertexShader, 'common', 'varying vec3 vOP; varying vec3 vWN2; varying float vS;')
    s.vertexShader = after(s.vertexShader, 'begin_vertex', /* glsl */`
      #ifdef USE_INSTANCING
        mat4 wfIM = instanceMatrix;
      #else
        mat4 wfIM = mat4( 1. );
      #endif
      vec3 sc = vec3( length( wfIM[0].xyz ), length( wfIM[1].xyz ), length( wfIM[2].xyz ) );
      vOP = ( wfIM * vec4( position, 1. ) ).xyz; vS = fract( wfIM[3].x * .137 + wfIM[3].z * .071 ); vWN2 = normalize( mat3( wfIM ) * ( normal / ( sc * sc ) ) );`)
    s.fragmentShader = after(s.fragmentShader, 'fog_pars_fragment', GLSL_NOISE + 'varying vec3 vOP; varying vec3 vWN2; varying float vS; uniform sampler2D tC, tN; uniform vec4 uR; uniform vec3 uTint;')
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      vec3 gN = normalize( vWN2 ), rN; float tRough;
      { vec3 q = vOP * uR.x; vec3 w = pow( abs( gN ), vec3( 4. ) ); w /= w.x + w.y + w.z;
        vec3 c = texture2D( tC, q.zy ).rgb * w.x + texture2D( tC, vec2( q.x, -q.z ) ).rgb * w.y + texture2D( tC, q.xy ).rgb * w.z;
        vec3 a = texture2D( tN, q.zy ).rgb, b = texture2D( tN, vec2( q.x, -q.z ) ).rgb, d = texture2D( tN, q.xy ).rgb;
        a.xy = a.xy * 2. - 1.; b.xy = b.xy * 2. - 1.; d.xy = d.xy * 2. - 1.;
        rN = normalize( gN + 1.2 * ( w.x * vec3( 0., a.y, a.x ) + w.y * vec3( b.x, 0., -b.y ) + w.z * vec3( d.xy, 0. ) ) );
        tRough = a.b * w.x + b.b * w.y + d.b * w.z;
        vec3 n = texture2D( uNoise, vOP.xz * .06 + vOP.y * .05 ).rgb;
        float band = vnoise( vec2( vOP.y * 1.1 + n.r * 4., 3. ) ) * .55 + vnoise( vec2( vOP.y * 4. + n.g * 2., 9. ) ) * .45;
        c *= uTint * mix( 1., .5 + band, uR.y ) * ( .75 + .3 * vS + .35 * n.g );
        c = mix( c, uDustColor * .8, smoothstep( .55, .95, gN.y ) * smoothstep( .35, .65, n.g ) * ( .55 - .4 * uR.z ) * uR.w );
        c = mix( c, c * vec3( .62, .82, .32 ) * 1.1, smoothstep( .3, .8, gN.y + n.r - .5 ) * uR.z );
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( tRough, .3, 1. );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( mat3( viewMatrix ) * rN );\n#include <normal_fragment_maps>')
  })
}
