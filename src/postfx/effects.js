import { Effect, EffectAttribute, BlendFunction } from 'postprocessing'
import { Matrix4, Uniform, Vector3 } from 'three'
import { runtime } from '../core/runtime.js'

/** Camera motion blur: each pixel's world position is reprojected with last frame's camera. */
export class MotionBlurEffect extends Effect {
  constructor({ camera, samples = 8 } = {}) {
    super('MotionBlur', /* glsl */`
      uniform mat4 invVP, prevVP; uniform float amount;
      void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
        vec4 w = invVP * vec4( vec3( uv, depth ) * 2. - 1., 1. ); w /= w.w; vec4 p = prevVP * w; vec2 v = ( uv - ( p.xy / p.w * .5 + .5 ) ) * amount;
        float l = length( v ); if ( l < .0008 || p.w <= 0. ) { outputColor = inputColor; return; } v *= min( 1., .035 / l );
        float j = fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711, .00584 ) ) ) ) - .5; vec3 c = inputColor.rgb;
        for ( int i = 1; i < SAMPLES; i++ ) c += min( texture2D( inputBuffer, uv - v * ( ( float( i ) + j ) / float( SAMPLES ) ) ).rgb, vec3( 40. ) );
        outputColor = vec4( c / float( SAMPLES ), inputColor.a );
      }`, {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.NORMAL,
      defines: new Map([['SAMPLES', String(samples)]]),
      uniforms: new Map([['invVP', new Uniform(new Matrix4())], ['prevVP', new Uniform(new Matrix4())], ['amount', new Uniform(0)]]),
    })
    this.cam = camera; this.vp = new Matrix4(); this.first = true; this.last = new Vector3()
  }

  update(_, __, dt) {
    const c = this.cam, u = this.uniforms
    this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    const jump = this.last.distanceToSquared(c.position) > 25                          // teleports must not smear
    u.get('prevVP').value.copy(this.first || jump ? this.vp : this.prev)
    u.get('invVP').value.copy(this.vp).invert()
    u.get('amount').value = dt > 0 && !runtime.freeze ? Math.min(1, 0.5 * (1 / 60) / dt * 1.6) : 0   // constant shutter at any frame rate
    this.prev = (this.prev ?? new Matrix4()).copy(this.vp); this.first = false; this.last.copy(c.position)
  }
}

/** Film-style grade after tone mapping: split-toning, contrast curve, saturation, grain, vignette. */
export class ColorGradeEffect extends Effect {
  constructor({ grade }) {
    super('ColorGrade', /* glsl */`
      uniform vec3 shadows, highs; uniform vec3 csg; uniform float night, t;
      float h12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
        vec3 c = pow( clamp( inputColor.rgb, 0., 1. ), vec3( 1. / 2.2 ) ); float l = dot( c, vec3( .2126, .7152, .0722 ) );
        c += shadows * ( 1. - smoothstep( 0., .55, l ) ) + highs * smoothstep( .4, 1., l ); c = mix( c, c + vec3( -.012, -.002, .02 ), night );
        c = mix( vec3( l ), c, csg.y ); c = mix( c, c * c * ( 3. - 2. * c ), csg.x );
        vec2 q = uv - .5; c *= 1. - dot( q, q ) * .55; c += ( h12( gl_FragCoord.xy + fract( t ) * 971. ) - .5 ) * csg.z;
        outputColor = vec4( pow( clamp( c, 0., 1. ), vec3( 2.2 ) ), inputColor.a );
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([['shadows', new Uniform(new Vector3(...grade.shadows))], ['highs', new Uniform(new Vector3(...grade.highs))], ['csg', new Uniform(new Vector3(grade.contrast, grade.saturation, 0.014))], ['night', new Uniform(0)], ['t', new Uniform(0)]]),
    })
  }

  update(_, __, dt) { this.uniforms.get('night').value = runtime.night; this.uniforms.get('t').value += dt }
}
