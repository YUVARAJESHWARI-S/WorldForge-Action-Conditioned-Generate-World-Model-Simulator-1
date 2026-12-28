/**
 * The action vector shared by the simulator, the recorder and the Python model.
 * Keep in step with ai/worldforge_ai/actions.py.
 */
export const ACTION_DIM = 12
export const ACTION_LAYOUT = ['forward', 'strafe', 'jump', 'sprint', 'interact', 'yaw_delta', 'pitch_delta', 'driving', 'throttle', 'steer', 'handbrake', 'reserved']

export function encodeAction({ fwd, side, jump, sprint, use, yaw, pitch, driving }) {
  const d = driving ? 1 : 0, w = 1 - d
  return [fwd * w, side * w, jump ? w : 0, sprint ? 1 : 0, use ? 1 : 0, yaw, pitch, d, fwd * d, side * d, jump ? d : 0, 0].map(v => v + 0)            // + 0 turns -0 into 0
}
