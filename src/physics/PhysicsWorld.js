import RAPIER from '@dimforge/rapier3d-compat'

let ready
export const initPhysics = () => (ready ??= RAPIER.init())

const STATIC = 0x0001, DYNAMIC = 0x0002, PLAYER = 0x0004
const groups = (member, filter) => (member << 16) | filter

/** Rapier rigid-body world: terrain heightfield, static colliders, loose props, walker and truck. */
export class PhysicsWorld {
  constructor(field) {
    this.R = RAPIER
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.field = field
    this.props = []
    const { n, data, size } = field, h = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i * n + j] = data[j * n + i]   // Rapier wants column-major
    this.ground = this.world.createCollider(RAPIER.ColliderDesc.heightfield(n - 1, n - 1, h, { x: size, y: 1, z: size }).setFriction(1).setCollisionGroups(groups(STATIC, 0xffff)))

    this.walker = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.32).setTranslation(0, 500, 0).setCollisionGroups(groups(PLAYER, STATIC | DYNAMIC)))
    this.cc = this.world.createCharacterController(0.03)
    this.cc.enableAutostep(0.42, 0.2, false)
    this.cc.enableSnapToGround(0.35)
    this.cc.setMaxSlopeClimbAngle(0.9)
    this.cc.setMinSlopeSlideAngle(1.0)
    this.cc.setApplyImpulsesToDynamicBodies(true)
    this.cc.setCharacterMass(75)
  }

  addStatic(c) {
    const d = c.type === 'cyl' ? RAPIER.ColliderDesc.cylinder(c.h / 2, c.r) : RAPIER.ColliderDesc.cuboid(c.s[0] / 2, c.s[1] / 2, c.s[2] / 2)
    d.setTranslation(...c.p).setFriction(0.9).setCollisionGroups(groups(STATIC, 0xffff))
    if (c.q) d.setRotation({ x: c.q[0], y: c.q[1], z: c.q[2], w: c.q[3] })
    return this.world.createCollider(d)
  }

  addTrimesh(pos, idx) {
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(pos, idx).setFriction(1).setCollisionGroups(groups(STATIC, 0xffff)))
  }

  addProp({ kind, p, yaw = 0, size, mass }) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p[0], p[1] + size[1] / 2 + 0.03, p[2]).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setLinearDamping(0.05).setAngularDamping(0.35))
    const d = kind === 'barrel' || kind === 'cone' ? RAPIER.ColliderDesc.cylinder(size[1] / 2, size[0] / 2) : RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
    const c = this.world.createCollider(d.setMass(mass).setFriction(0.7).setRestitution(0.12).setCollisionGroups(groups(DYNAMIC, 0xffff)), b)
    const prop = { kind, body: b, collider: c, size, mass, held: false }
    this.props.push(prop)
    return prop
  }

  addTruck(p, yaw, dim) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p[0], p[1] + 1.1, p[2]).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setAngularDamping(0.6).setCanSleep(false))
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(dim.w / 2, 0.32, dim.l / 2).setTranslation(0, 0.12, 0).setMass(1500).setFriction(0.4).setCollisionGroups(groups(DYNAMIC, 0xffff)), b)
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(dim.w / 2 - 0.12, 0.35, 0.95).setTranslation(0, 0.75, 0.1).setMass(120).setCollisionGroups(groups(DYNAMIC, 0xffff)), b)
    const v = this.world.createVehicleController(b)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {          // front is -z
      v.addWheel({ x: x * dim.track / 2, y: -0.05, z: z < 0 ? -dim.front : dim.rear }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.34, dim.r)
    }
    for (let i = 0; i < 4; i++) {
      v.setWheelSuspensionStiffness(i, 28); v.setWheelMaxSuspensionTravel(i, 0.28); v.setWheelSuspensionCompression(i, 2.6)
      v.setWheelSuspensionRelaxation(i, 3.4); v.setWheelFrictionSlip(i, 1.9); v.setWheelSideFrictionStiffness(i, 1); v.setWheelMaxSuspensionForce(i, 40000)
    }
    this.truck = { body: b, ctl: v }
    return this.truck
  }

  /** Scripted mover (traffic, haul truck) that pushes the player and loose objects. */
  addKinematic(size) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -400, 0))
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setCollisionGroups(groups(STATIC, 0xffff)), b)
    return { move: (x, y, z, yaw) => { b.setNextKinematicTranslation({ x, y, z }); b.setNextKinematicRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }) } }
  }

  /** Slide the capsule against the world. Returns the movement that was possible. */
  moveWalker(delta) {
    this.cc.computeColliderMovement(this.walker, delta, undefined, groups(PLAYER, STATIC | DYNAMIC))
    const m = this.cc.computedMovement(), t = this.walker.translation()
    this.walker.setTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z })
    return { move: m, grounded: this.cc.computedGrounded() }
  }

  ray(o, d, max, exclude) {
    const hit = this.world.castRay(new RAPIER.Ray(o, d), max, true, undefined, undefined, this.walker, exclude)
    return hit && { dist: hit.timeOfImpact, collider: hit.collider }
  }

  /** Fixed-size substeps keep physics stable at low frame rates. */
  step(dt) {
    const k = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 50)))), h = Math.min(dt, 0.12) / k
    if (h <= 0) return
    this.world.timestep = h
    for (let i = 0; i < k; i++) {
      this.truck?.ctl.updateVehicle(h, undefined, groups(DYNAMIC, STATIC))
      this.world.step()
    }
  }

  dispose() { this.world.free() }
}
