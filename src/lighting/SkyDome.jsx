import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { ShaderMaterial, BackSide, Color, Vector3 } from 'three'
import { sky } from './atmosphere.js'
import { runtime } from '../core/runtime.js'
import { shared, GLSL_NOISE } from '../shaders/global.js'

const frag = /* glsl */`
varying vec3 vD;
uniform vec3 zenith, horizon, sun, sunDir; uniform float sunPower, cloud, night, uTime, flash; uniform vec3 uWind;
${GLSL_NOISE}
float den( vec2 p, int o ) { return fbm2( p, o ); }
void main() {
  vec3 d = normalize( vD ); float h = max( d.y, 0. );
  float mu = dot( d, sunDir );
  vec3 c = mix( horizon, zenith, 1. - exp( -h * 4.2 ) );
  float day = clamp( sunPower * .3, 0., 1. );
  c += sun * ( pow( max( mu, 0. ), 5. ) * .16 * ( 1. - h ) + pow( max( mu, 0. ), 90. ) * .45 + pow( max( mu, 0. ), 900. ) * 2. ) * day;
  c += sun * smoothstep( .99988, .99995, mu ) * 60. * day;
  if ( night > .01 && d.y > 0. ) {
    vec2 g = d.xz / ( .35 + d.y ) * 130.; vec2 id = floor( g ); vec2 r = hash22( id ); float s = step( .982, hash12( id + 3.3 ) );
    float tw = .75 + .25 * sin( uTime * ( 1. + 3. * r.x ) + r.y * 40. );
    c += s * smoothstep( .16, .0, length( fract( g ) - .2 - .6 * r ) ) * tw * night * smoothstep( 0., .2, d.y ) * vec3( .8, .9, 1.1 ) * ( .08 + 1.1 * r.x * r.x * r.x );
    vec3 md = normalize( vec3( -.35, .62, .45 ) ); float mm = dot( d, md );
    c += night * ( smoothstep( .99965, .9998, mm ) * vec3( 1.5, 1.6, 1.7 ) + pow( max( mm, 0. ), 400. ) * .06 );
  }
  if ( d.y > .012 ) {
    vec2 p = d.xz / ( d.y + .09 ) * 1.15 + uWind.xy * uTime * .0045 * ( .4 + uWind.z );
    float th = mix( .74, .30, cloud );
    float n = den( p, 6 ), k = smoothstep( th, th + .26, n );
    vec2 toSun = normalize( sunDir.xz + 1e-4 ) * .16;
    float shade = clamp( ( n - den( p + toSun, 4 ) ) * 2.6 + .5, 0., 1. );
    vec3 base = mix( horizon * .62 + zenith * .35, horizon * .85 + .02 * day, .4 );
    vec3 lit = base + sun * sunPower * ( .055 + .15 * shade ) * ( 1. - .5 * smoothstep( .6, 1., cloud ) ) + sun * pow( max( mu, 0. ), 8. ) * .5 * day * ( 1. - k * .6 );
    lit = mix( lit, base * ( .55 + .8 * shade ), smoothstep( .75, 1., cloud ) );
    lit += flash * vec3( .7, .8, 1. ) * smoothstep( .35, .75, n );
    c = mix( c, lit, k * smoothstep( .012, .16, d.y ) * .95 );
    float ci = smoothstep( .5, .9, vnoise( p * vec2( .7, 3.2 ) + 9. ) * .6 + vnoise( p * vec2( 2.2, 9. ) ) * .4 ) * ( 1. - cloud ) * .3;
    c = mix( c, horizon + sun * day * .3, ci * smoothstep( .05, .35, d.y ) );
  }
  c = mix( horizon, c, smoothstep( -.02, .1, d.y ) );
  gl_FragColor = vec4( c + ( hash12( gl_FragCoord.xy ) - .5 ) * .004, 1. );
}`

export function SkyDome() {
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { zenith: { value: new Color() }, horizon: { value: new Color() }, sun: { value: new Color() }, sunDir: { value: new Vector3() }, sunPower: { value: 0 }, cloud: { value: 0 }, night: { value: 0 }, flash: { value: 0 }, uTime: shared.uTime, uWind: shared.uWind },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; }',
    fragmentShader: frag,
  }), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    const u = mat.uniforms
    u.zenith.value.copy(sky.zenith); u.horizon.value.copy(sky.horizon); u.sun.value.copy(sky.sun); u.sunDir.value.copy(runtime.sunDir)
    u.sunPower.value = sky.sunPower; u.cloud.value = runtime.wx.cloud; u.night.value = runtime.night; u.flash.value = runtime.flash
  })
  return <mesh material={mat} frustumCulled={false} renderOrder={1000}><sphereGeometry args={[1, 48, 32]} /></mesh>
}
