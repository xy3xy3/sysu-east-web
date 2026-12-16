import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { createCampusBike } from './campus-bike.js'
import { createCampusWorld } from './campus-motion.js'
import { createFrog } from './frog.js'

const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const nearBike = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) <= 3.25 && Math.abs(a.y - b.y) < 0.8
const deg = 180 / Math.PI

function contactShadow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const fade = ctx.createRadialGradient(32, 32, 3, 32, 32, 32)
  fade.addColorStop(0, '#26392e70')
  fade.addColorStop(0.55, '#26392e45')
  fade.addColorStop(1, '#26392e00')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 64, 64)
  const mesh = new Mesh(new PlaneGeometry(1.55, 1.55), new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

export function createRoaming(scene) {
  // Read the fixed campus before adding the two moving models.
  const world = createCampusWorld(scene)
  const person = world.spawn(939, 222, 0)
  const parked = world.spawn(person.x - 1.2, person.z + 1.1, person.yaw)
  const bike = createCampusBike()
  const frog = createFrog()
  const shadow = contactShadow()
  scene.add(bike.group, frog.root, shadow)
  const eye = new Vector3(), desired = new Vector3(), look = new Vector3()
  let yaw = person.yaw, pitch = -0.09, rideOffset = 0
  let firstPerson = false, riding = false, lastTime, clock = 0
  let walkPhase = 0, pedalPhase = 0, bikeDistance = 0
  let chaseFraction = 1

  function visible(value) {
    bike.group.visible = frog.root.visible = shadow.visible = value
    lastTime = undefined
    if (!value) {
      person.speed = person.steer = person.vx = person.vz = 0
    }
  }

  function view() {
    firstPerson = !firstPerson
    chaseFraction = 1
  }

  function turn(dx, dy) {
    const angle = -dx * 0.0042
    if (riding) rideOffset = clamp(rideOffset + angle, -1.65, 1.65)
    else yaw = wrap(yaw + angle)
    pitch = clamp(pitch - dy * 0.0042, -1.05, 0.9)
  }

  function relocate(x, y, z, yaw) {
    Object.assign(person, {x, y, z, yaw, ground: y, grounded: true,
      speed: 0, steer: 0, vx: 0, vz: 0, vy: 0})
  }

  function mount() {
    if (!riding) {
      if (!nearBike(person, parked) || !person.grounded || !world.canRide(parked)) return
      relocate(parked.x, parked.y, parked.z, parked.yaw)
      rideOffset = 0
      riding = true
      return
    }

    if (person.speed > 1.1 || !person.grounded) return
    const s = Math.sin(person.yaw), c = Math.cos(person.yaw)
    for (const [right, forward] of [[1, 0], [-1, 0], [1, -0.5], [-1, -0.5], [0, -1.35]]) {
      const x = person.x - c * right + s * forward
      const z = person.z + s * right + c * forward
      const y = world.floorAt(x, z, person.y)
      if (y == null || Math.abs(y - person.y) > 0.45 || !world.isClear(x, z, y)) continue
      Object.assign(parked, {x: person.x, y: person.y, z: person.z, yaw: person.yaw})
      relocate(x, y, z, person.yaw)
      yaw = wrap(person.yaw + rideOffset)
      riding = false
      break
    }
  }

  function status() {
    return {
      active: true, firstPerson, riding, nearbyBike: nearBike(person, parked),
      speed: person.speed, mustStop: riding && (person.speed > 1.1 || !person.grounded),
    }
  }

  function render(camera, now, input) {
    const dt = lastTime == null ? 0 : clamp((now - lastTime) / 1000, 0, 0.085)
    lastTime = now
    clock += dt
    const distanceBefore = person.distance
    world.step(person, {...input, yaw, riding, fast: input.sprint}, dt)
    const travelled = person.distance - distanceBefore
    if (riding) {
      pedalPhase += travelled * 2.02
      bikeDistance += travelled
      if (Math.abs(input.right) > 0.1) rideOffset *= Math.exp(-dt * 4.5)
    } else walkPhase += travelled * 4
    const bikeAt = riding ? person : parked
    bike.update({distance: bikeDistance, phase: pedalPhase, steer: riding ? person.steer : 0})
    bike.group.position.set(bikeAt.x, bikeAt.y, bikeAt.z)
    bike.group.rotation.y = bikeAt.yaw
    frog.root.position.set(person.x, person.y, person.z)
    frog.root.rotation.y = person.yaw
    const floor = world.floorAt(person.x, person.z, person.ground ?? person.y)
    shadow.visible = floor != null
    if (floor != null) {
      shadow.position.set(person.x, floor + 0.045, person.z)
      shadow.scale.set(riding ? 0.75 : 1, riding ? 1.4 : 1, 1)
    }

    const heading = riding ? person.yaw + rideOffset : yaw
    const s = Math.sin(heading), c = Math.cos(heading)
    const bob = person.grounded && !riding ? Math.sin(walkPhase * 2) * Math.min(person.speed * 0.009, 0.035) : 0
    const bikePOV = riding && firstPerson
    const cameraPitch = bikePOV ? clamp(pitch - 0.19, -1.2, 0.75) : pitch
    const fov = bikePOV ? (camera.aspect < 0.8 ? 83 : 76) : (camera.aspect < 0.8 ? 70 : 58)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    eye.set(person.x, person.y + (bikePOV ? 1.69 : riding ? 1.84 : 1.45) + bob, person.z)
    look.set(s * Math.cos(cameraPitch), Math.sin(cameraPitch), c * Math.cos(cameraPitch))
    if (firstPerson) {
      camera.position.copy(eye)
      if (bikePOV) {
        camera.position.x -= Math.sin(person.yaw) * 0.25
        camera.position.z -= Math.cos(person.yaw) * 0.25
      } else camera.position.addScaledVector(look, 0.11)
      camera.lookAt(desired.copy(camera.position).add(look))
    } else {
      const distance = riding ? 4.6 : 3.6
      desired.copy(eye).addScaledVector(look, -distance)
      desired.y += 0.48
      desired.y = Math.max(desired.y, (world.floorAt(desired.x, desired.z, person.y) ?? person.y) + 0.28)
      const available = world.cameraFraction(eye, desired)
      chaseFraction = available < chaseFraction ? available
        : chaseFraction + (available - chaseFraction) * (1 - Math.exp(-dt * 10))
      camera.position.copy(eye).lerp(desired, chaseFraction)
      camera.lookAt(desired.copy(eye).addScaledVector(look, 2.55))
    }

    frog.update({time: clock, speed: person.speed, phase: walkPhase, bikePose: riding ? bike.pose : null,
      firstPerson: firstPerson || chaseFraction < 0.2, airborne: !person.grounded})
    return [person.x, person.z, firstPerson ? 1 : 4, -heading * deg]
  }

  return {visible, view, turn, mount, status, render}
}
