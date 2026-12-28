import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedMesh, PlaneGeometry, ShaderMaterial, AdditiveBlending, Matrix4, Color, Vector3, Quaternion } from 'three'
import { shared } from '../shaders/global.js'
import { runtime } from '../core/runtime.js'
import { useStore } from '../state/store.js'

/**
 * Only a few lamps near you are real lights. Every other lamp still throws a soft pool on the
 * ground through one instanced additive draw call, so streets stay lit into the distance.
 */
export function LampPools({ world }) {
  const mesh = useMemo(() => {
    const g = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), list = world.lamps
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10,
      uniforms: { uNight: shared.uNight, uWet: shared.uWet, uOn: { value: 1 }, uNoise: shared.uNoise },
      vertexShader: 'varying vec2 vP; varying vec3 vC; varying vec3 vW; void main() { vP = position.xz; vC = instanceColor; vec4 w = instanceMatrix * vec4( position, 1. ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`varying vec2 vP; varying vec3 vC, vW; uniform float uNight, uOn, uWet; uniform sampler2D uNoise;
        void main() { float r = length( vP ); float f = pow( max( 1. - r, 0. ), 1.6 ) / ( 1. + 7. * r * r ); vec3 n = texture2D( uNoise, vW.xz * .09 ).rgb; float d = length( vW - cameraPosition );
          float far = smoothstep( 16., 42., d ); gl_FragColor = vec4( vC * f * uNight * uOn * ( .7 + .6 * n.g ) * ( 1. - .35 * uWet ) * far * exp( -d * .0035 ), 1. ); }`,
    })
    const i = new InstancedMesh(g, m, Math.max(1, list.length)), c = new Color(); i.count = list.length
    list.forEach((l, k) => { const y = world.groundAt(l.pos[0], l.pos[2]), h = l.pos[1] - y, s = Math.min(30, h * 2.1); i.setMatrixAt(k, new Matrix4().compose(new Vector3(l.pos[0], y + (world.def.id === 'city' ? 0.2 : 0.08), l.pos[2]), new Quaternion(), new Vector3(s, 1, s))); i.setColorAt(k, c.set(l.color ?? 0xffc98a).multiplyScalar(0.10 * (l.power ?? 160) / Math.max(4, h * h))) })
    i.computeBoundingSphere(); i.renderOrder = 4
    return i
  }, [world])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose() }, [mesh])
  useFrame(() => { mesh.visible = runtime.night > 0.02; mesh.material.uniforms.uOn.value = world.def.lampsNeedPower && !useStore.getState().power ? 0 : 1 })
  return <primitive object={mesh} />
}
