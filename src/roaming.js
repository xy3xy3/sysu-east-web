import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { createCampusBike } from './campus-bike.js'
import { createCampusWorld } from './campus-motion.js'
import { createFrog, FROG_LAUGH_DURATION } from './frog.js'

const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const nearBike = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) <= 3.25 && Math.abs(a.y - b.y) < 0.8
const deg = 180 / Math.PI
const maxDown = 1.53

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
  let modelYaw=person.yaw, emoteTurn=false
  let firstPerson = false, riding = false, lastTime, clock = 0
  let walkPhase = 0, pedalPhase = 0, bikeDistance = 0, laughStart = null
  let chaseFraction = 1

  function visible(value) {
    bike.group.visible = frog.root.visible = shadow.visible = value
    lastTime = undefined
    if (!value) {
      person.speed = person.steer = person.vx = person.vz = 0
      person.backing=false
      person.reverseHold=0
      laughStart = null
      modelYaw=person.yaw
      emoteTurn=false
    }
  }

  function view() {
    firstPerson = !firstPerson
    chaseFraction = 1
    if (!firstPerson) pitch = Math.max(-1.05, pitch)
  }

  function turn(dx, dy) {
    const angle = -dx * 0.0042
    if (riding) rideOffset = clamp(rideOffset + angle, -1.65, 1.65)
    else yaw = wrap(yaw + angle)
    pitch = clamp(pitch - dy * 0.0042, firstPerson ? -maxDown : -1.05, 0.9)
  }

  function relocate(x, y, z, yaw) {
    Object.assign(person, {x, y, z, yaw, ground: y, grounded: true,
      speed: 0, steer: 0, vx: 0, vz: 0, vy: 0, backing:false, reverseHold:0})
  }

  function mount() {
    if (!riding) {
      if (!nearBike(person, parked) || !person.grounded || !world.canRide(parked)) return
      relocate(parked.x, parked.y, parked.z, parked.yaw)
      rideOffset = 0
      laughStart = null
      riding = true
      return
    }

    if (person.speed > 1.1 || !person.grounded) return
    const s = Math.sin(person.yaw), c = Math.cos(person.yaw)
    for (const [right,forward] of [[1,0],[-1,0],[1,-.5],[-1,-.5],[0,-1.35],
        [1.42,0],[-1.42,0],[.92,-1.25],[-.92,-1.25],[0,1.47]]) {
      const x = person.x - c * right + s * forward
      const z = person.z + s * right + c * forward
      const y = world.floorAt(x,z,person.y)
      if (y==null || Math.abs(y-person.y)>.45 || !world.isClear(x,z,y)) continue
      // Don't dismount across a trunk, wall, or gap, even if the far endpoint is open.
      let clear = true
      for(let t=.18;t<1;t+=.18) {
        const tx=person.x+(x-person.x)*t,tz=person.z+(z-person.z)*t
        const h=world.floorAt(tx,tz,person.y)
        if(h==null || Math.abs(h-person.y)>.38 || !world.isClear(tx,tz,h,.29,1.6)) {
          clear=false
          break
        }
      }
      if(!clear) continue
      Object.assign(parked, {x:person.x,y:person.y,z:person.z,yaw:person.yaw})
      relocate(x,y,z,person.yaw)
      yaw=wrap(person.yaw+rideOffset)
      riding=false
      return
    }
    return '旁边没有下车空间，按住 S 慢慢倒出来'

  }

  function laugh() {
    if (riding || !person.grounded || laughStart != null) return
    person.speed = person.vx = person.vz = 0
    laughStart = clock
  }

  function summon() {
    if (riding || !person.grounded) return '站稳后再召车'
    const floor = person.ground ?? person.y
    for (const range of [1.55, 2.05, 2.65]) {
      for (const angle of [-.79, .79, -1.31, 1.31, 0, -1.89, 1.89, Math.PI]) {
        const x = person.x + range * Math.sin(yaw+angle)
        const z = person.z + range * Math.cos(yaw+angle)
        const y = world.floorAt(x,z,floor)
        if (y == null || Math.abs(y-floor) > .30 || !world.isClear(x,z,y,.78,2)) continue
        const contacts = [-.72,.72].map(d => ({
          x: x+Math.sin(yaw)*d, z: z+Math.cos(yaw)*d,
        }))
        if (!contacts.every(p => {
          const h = world.floorAt(p.x,p.z,y)
          return h != null && Math.abs(h-y)<.22 && world.isClear(p.x,p.z,h,.31,1.7)
        })) continue
        // Do not spawn on the other side of a wall, into water, or off an edge.
        let accessible=true
        for (let t=.22;t<1;t+=.19) {
          const nx=person.x+(x-person.x)*t,nz=person.z+(z-person.z)*t
          const h=world.floorAt(nx,nz,floor)
          if(h==null || !world.isClear(nx,nz,h,.3,1.62)) { accessible=false; break }
        }
        if(!accessible) continue
        Object.assign(parked,{x,y,z,yaw,ground:y,grounded:true})
        pedalPhase=bikeDistance=0
        return '小蓝车已到身边'
      }
    }
    return '这里放不下小蓝车，往空地走两步再试'
  }

  function status() {
    return {
      active: true, firstPerson, riding, nearbyBike: nearBike(person, parked),
      speed: person.speed, mustStop: riding && (person.speed > 1.1 || !person.grounded),
      laughing: laughStart != null, canEmote: !riding && person.grounded,
      backing:riding && !!person.backing,
    }
  }

  function render(camera, now, input) {
    const dt = lastTime == null ? 0 : clamp((now - lastTime) / 1000, 0, 0.085)
    lastTime = now
    clock += dt
    if (laughStart != null && (
      clock-laughStart >= FROG_LAUGH_DURATION || input.jump ||
      Math.abs(input.forward) > .15 || Math.abs(input.right) > .15
    )) laughStart=null
    const distanceBefore = person.distance
    world.step(person, {...input, yaw, riding, fast: input.sprint}, dt)
    const travelled = person.distance - distanceBefore
    if (riding) {
      if (!person.backing) pedalPhase += travelled * 2.02
      bikeDistance += travelled * (person.backing ? -1 : 1)
      if (Math.abs(input.right) > 0.1) rideOffset *= Math.exp(-dt * 4.5)
    } else walkPhase += travelled * 4
    const bikeAt = riding ? person : parked
    bike.update({distance: bikeDistance, phase: pedalPhase, steer: riding ? person.steer : 0})
    bike.group.position.set(bikeAt.x, bikeAt.y, bikeAt.z)
    bike.group.rotation.y = bikeAt.yaw
    frog.root.position.set(person.x, person.y, person.z)
    // Backpedalling and sidestepping shouldn't rotate the hips under the eyes.
    const onFootPOV = firstPerson && !riding
    frog.root.rotation.y = onFootPOV ? yaw : person.yaw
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
    // Bias the rider's forward view toward the grips. Fade the bias toward
    // the downward limit, so a rider can lift their gaze without a dead zone.
    const portrait = clamp((0.85 - camera.aspect) / 0.4, 0, 1)
    const gripBias = (0.31 + portrait * 0.06) * Math.min(1, (pitch + maxDown) / (maxDown - 0.09))
    const cameraPitch = bikePOV ? pitch - gripBias : pitch
    // Lean over the round belly when looking at the feet. Keep the normal
    // forward view stable and give a narrow portrait screen enough room to
    // include the hands at the edges of the frame.
    const down = clamp((-cameraPitch - 0.63) / (maxDown - 0.63), 0, 1)
    const lean = down * down * (3 - 2 * down)
    const fov = bikePOV ? 94 + portrait * 6
      : onFootPOV ? 72 + portrait * 10 + lean * (4 + portrait * 16)
      : camera.aspect < 0.8 ? 70 : 58
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    eye.set(person.x, person.y + (bikePOV ? 1.77 : riding ? 1.84 : 1.45) + bob, person.z)
    look.set(s * Math.cos(cameraPitch), Math.sin(cameraPitch), c * Math.cos(cameraPitch))
    if (firstPerson) {
      const offset = bikePOV ? -0.10 + 0.41 * lean : 0.18 + 0.35 * lean
      const facing = bikePOV ? person.yaw : yaw
      desired.set(eye.x + Math.sin(facing) * offset, eye.y, eye.z + Math.cos(facing) * offset)
      camera.position.copy(eye).lerp(desired, world.cameraFraction(eye, desired))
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

    // A wall squeezing the chase camera isn't an explicit first-person view.
    frog.root.visible = firstPerson || chaseFraction >= 0.2
    const speed = Math.max(person.speed, 0.01)
    frog.update({time: clock, speed: person.speed, phase: walkPhase, bikePose: riding ? bike.pose : null,
      strideForward: onFootPOV ? clamp((s * person.vx + c * person.vz) / speed, -1, 1) : 1,
      strideRight: onFootPOV ? clamp((s * person.vz - c * person.vx) / speed, -1, 1) : 0,
      firstPerson, airborne: !person.grounded, laughTime: laughStart == null ? null : clock-laughStart})
    return [person.x, person.z, firstPerson ? 1 : 4, -heading * deg]
  }

  return {visible, view, turn, mount, laugh, summon, status, render}
}
