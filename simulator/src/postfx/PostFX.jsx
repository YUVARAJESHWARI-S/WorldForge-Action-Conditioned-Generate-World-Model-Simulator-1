import { useMemo, useEffect, useRef } from 'react'
import { useThree, useFrame } from '@react-three/fiber'
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, DepthOfFieldEffect, KernelSize } from 'postprocessing'
import { HalfFloatType, NoToneMapping } from 'three'
import { N8AOPostPass } from 'n8ao'
import { MotionBlurEffect, ColorGradeEffect } from './effects.js'
import { useStore } from '../state/store.js'
import { QUALITY } from '../core/quality.js'
import { runtime } from '../core/runtime.js'
import { damp } from '../core/noise.js'

/** render -> ambient occlusion -> depth of field -> motion blur -> bloom + filmic tone map + grade + SMAA */
export function PostFX({ world }) {
  const { gl, scene, camera, size } = useThree()
  const preset = useStore(s => s.settings.quality), blur = useStore(s => s.settings.motionBlur), dof = useStore(s => s.settings.dof)
  const focus = useRef(12)
  const fx = useMemo(() => {
    const q = QUALITY[preset], c = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: preset === 'ultra' ? 4 : 0 })
    c.addPass(new RenderPass(scene, camera))
    if (q.ao) {
      const ao = new N8AOPostPass(scene, camera, 1, 1)
      ao.setQualityMode(q.ao); Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1.1, intensity: 2.6, halfRes: preset !== 'ultra', depthAwareUpsampling: true, gammaCorrection: false, transparencyAware: false })
      c.addPass(ao)
    }
    let d = null
    if (dof) { d = new DepthOfFieldEffect(camera, { focusDistance: 12, focusRange: 10, bokehScale: 3.2 }); c.addPass(new EffectPass(camera, d)) }
    if (blur && preset !== 'low') c.addPass(new EffectPass(camera, new MotionBlurEffect({ camera, samples: preset === 'ultra' ? 12 : 7 })))
    const e = [new BloomEffect({ intensity: 0.55, luminanceThreshold: 1.1, luminanceSmoothing: 0.4, mipmapBlur: true, kernelSize: KernelSize.MEDIUM, radius: 0.72 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new ColorGradeEffect({ grade: world.def.grade })]
    c.addPass(new EffectPass(camera, ...e))
    if (q.smaa) c.addPass(new EffectPass(camera, new SMAAEffect()))
    return { c, d }
  }, [gl, scene, camera, preset, blur, dof, world])
  useEffect(() => { gl.toneMapping = NoToneMapping; return () => fx.c.dispose() }, [fx, gl])
  useEffect(() => { fx.c.setSize(size.width, size.height) }, [fx, size])
  useFrame((_, dt) => {
    if (fx.d) {                                             // autofocus on whatever is at the crosshair
      const hit = world.physics.ray(camera.position, runtime.look, 160)
      focus.current = damp(focus.current, hit ? Math.max(0.8, hit.dist) : 160, 5, Math.min(dt, 0.1))
      fx.d.cocMaterial.focusDistance = focus.current; fx.d.cocMaterial.focusRange = 2 + focus.current * 1.1
    }
    gl.info.autoReset = false; gl.info.reset()
    fx.c.render(dt)
  }, 1)
  return null
}
