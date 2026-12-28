/**
 * Transport for a future neural renderer: the model streams video down, actions go up on an
 * unordered data channel. Nothing in the UI uses this yet, because POST /api/stream/offer
 * answers 501 until a model service with trained weights is attached.
 */
export class WorldStream {
  constructor({ onTrack, onState } = {}) {
    this.pc = new RTCPeerConnection(); this.onState = onState
    this.pc.addTransceiver('video', { direction: 'recvonly' })
    this.actions = this.pc.createDataChannel('actions', { ordered: false, maxRetransmits: 0 })
    this.pc.ontrack = e => onTrack?.(e.streams[0])
    this.pc.onconnectionstatechange = () => onState?.(this.pc.connectionState)
  }

  async connect() {
    await this.pc.setLocalDescription(await this.pc.createOffer())
    await new Promise(r => { if (this.pc.iceGatheringState === 'complete') r(); else this.pc.addEventListener('icegatheringstatechange', () => this.pc.iceGatheringState === 'complete' && r()) })
    const r = await fetch('/api/stream/offer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(this.pc.localDescription) })
    const body = await r.json()
    if (!r.ok) { this.close(); throw new Error(body.error) }
    await this.pc.setRemoteDescription(body)
  }

  /** action: number[ACTION_DIM] */
  send(action) { if (this.actions.readyState === 'open') this.actions.send(new Float32Array(action)) }
  close() { this.pc.close() }
}
