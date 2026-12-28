import { ShaderChunk, Material, Vector3, Vector4, Color } from 'three'

/**
 * Uniforms shared by every material in the scene. One object is attached to all programs,
 * so weather and time of day update everything by changing a value once per frame.
 */
export const shared = {
  uTime: { value: 0 },
  uWet: { value: 0 },
  uNight: { value: 0 },
  uWind: { value: new Vector3(1, 0, 0.3) },          // xy = direction (x,z), z = strength
  uSunDir: { value: new Vector3(0, 1, 0) },
  uFogSun: { value: new Color(1, 0.8, 0.6) },        // colour of light scattered towards the viewer
  uFogShape: { value: new Vector4(0, 0.02, 0.25, 0) }, // base height, falloff, uniform share, -
  uDustColor: { value: new Color(0.45, 0.38, 0.3) },
  uNoise: { value: null },
}

export const GLSL_UNIFORMS = /* glsl */`
uniform float uTime, uWet, uNight;
uniform vec3 uWind, uSunDir, uFogSun, uDustColor;
uniform vec4 uFogShape;
uniform sampler2D uNoise;
`

export const GLSL_NOISE = /* glsl */`
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash13(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.7; a*=.5; } return s; }
`

// ---- fog: exponential height fog with in-scattered sunlight -----------------------------------
ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif
`
ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogRay = mvPosition.xyz * mat3( viewMatrix );
#endif
`
ShaderChunk.fog_pars_fragment = GLSL_UNIFORMS + /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vFogRay;
  float wfFog( vec3 ray, out vec3 col ) {
    float d = length( ray ); vec3 dir = ray / max( d, 1e-4 );
    float k = uFogShape.y, t = k * dir.y;
    float layer = exp( -k * max( cameraPosition.y - uFogShape.x, -40. ) ) * ( abs( t ) < 1e-5 ? d : ( 1. - exp( -clamp( d * t, -30., 30. ) ) ) / t );
    float od = fogDensity * ( layer * ( 1. - uFogShape.z ) + d * uFogShape.z );
    float mu = max( dot( dir, uSunDir ), 0. );
    col = fogColor + uFogSun * ( .55 * pow( mu, 6. ) + .5 * pow( mu, 60. ) );
    return 1. - exp( -od );
  }
#endif
`
ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  { vec3 fc; float ff = wfFog( vFogRay, fc ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, ff ); }
#endif
`

// ---- wetness: rain darkens and smooths every standard surface -------------------------------------
ShaderChunk.normal_fragment_maps += /* glsl */`
#if defined( STANDARD ) && defined( USE_FOG )
  if ( uWet > .001 ) {
    float wUp = clamp( dot( viewMatrix[1].xyz, normal ), 0., 1. );
    float w = uWet * ( .3 + .7 * wUp );
    #ifdef WF_GROUND
      vec3 wp = vFogRay + cameraPosition;
      float pud = smoothstep( .5, .62, texture2D( uNoise, wp.xz * .013 ).r + .10 * texture2D( uNoise, wp.xz * .11 ).g - .05 ) * smoothstep( .86, .97, wUp ) * uWet * WF_GROUND;
      vec2 rp = wp.xz * 3.; vec2 ri = floor( rp ); float rt = fract( uTime * 1.3 + hash12( ri ) ); float rd = length( fract( rp ) - .5 );
      float ring = sin( ( rd - rt * .5 ) * 60. ) * smoothstep( .08, 0., abs( rd - rt * .5 ) ) * ( 1. - rt ) * uWet;
      normal = normalize( mix( normal, viewMatrix[1].xyz + ring * .12, pud * .96 ) );
      diffuseColor.rgb *= 1. - .35 * pud;
      roughnessFactor = mix( roughnessFactor, .04, pud );
    #endif
    diffuseColor.rgb *= 1. - .42 * w * ( 1. - metalnessFactor );
    roughnessFactor = mix( roughnessFactor, min( roughnessFactor, .22 ), w * .8 );
  }
#endif
`

// Attach the shared uniforms to every program three.js compiles.
export function bindShared(shader) { Object.assign(shader.uniforms, shared) }
Material.prototype.onBeforeCompile = bindShared

/** Extend a built-in material: fn(shader) edits GLSL after the shared uniforms are bound. */
export function patch(material, key, fn) {
  material.onBeforeCompile = s => { bindShared(s); fn(s) }
  material.customProgramCacheKey = () => key
  return material
}

/** Insert GLSL after a #include line. */
export const after = (src, chunk, code) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`)
export const before = (src, chunk, code) => src.replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`)
