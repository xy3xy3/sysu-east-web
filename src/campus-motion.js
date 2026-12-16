import { Matrix4, Vector3, MathUtils } from 'three'
import { groundHeight } from './library-grade.js'

const { clamp, damp } = MathUtils
const cell = n => Math.floor(n / 10)
const key = (x, z) => z * 256 + x
// Mingde’s top stair meets a .24 m deck lip in a single .3975 m rise.
const stepUp = .4
const walkRadius = .36, bikeRadius = .62
const approach = (v, target, dv) => v + clamp(target - v, -dv, dv)

// Build once from the *static* campus, before adding the visitor and bicycle.
// Near a footstep we only visit the current 10 m cell, not the whole campus.
export function createCampusWorld(scene) {
  const grid = new Map()
  const near = (x, z) => grid.get(key(cell(x), cell(z)))
  function add(x0, z0, x1, z1, shape) {
    // Include nearby obstacles whose edge lies across a cell boundary.
    for (let i = Math.max(0, cell(x0 - 1)); i <= Math.min(156, cell(x1 + 1)); i++) {
      for (let j = Math.max(0, cell(z0 - 1)); j <= Math.min(198, cell(z1 + 1)); j++) {
        const id = key(i, j)
        if (!grid.has(id)) grid.set(id, [])
        grid.get(id).push(shape)
      }
    }
  }

  // Hold the oriented footprint and plane of each block instead of an AABB.
  // AABB tests alone would close diagonal roads and the sloping bridge ramps.
  const matrix = new Matrix4()
  function blocks(mesh) {
    const g = mesh.geometry
    if (!['BoxGeometry', 'CylinderGeometry', 'IcosahedronGeometry'].includes(g.type)) return
    g.computeBoundingBox()
    const size = g.boundingBox.getSize(new Vector3())
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      matrix.premultiply(mesh.matrixWorld)
      const m = matrix.elements, x = m[12], y = m[13], z = m[14]
      const u = Math.hypot(m[0], m[2]), v = Math.hypot(m[8], m[10])
      if (!u || !v || !m[5]) continue
      const halfHeight = Math.abs(m[5]) * size.y / 2
      const rise = (Math.abs(m[1])*size.x + Math.abs(m[9])*size.z)/2
      if (y - halfHeight - rise > 17 || y + halfHeight + rise < -6) continue
      const c = m[0]/u, s = m[2]/u, w = u*size.x/2, d = v*size.z/2
      const dx = Math.abs(c)*w + Math.abs(s)*d, dz = Math.abs(c)*d + Math.abs(s)*w
      add(x-dx, z-dz, x+dx, z+dz, {
        x, z, c, s, w, d, top: y + halfHeight, bottom: y - halfHeight,
        slopeU: m[1]/u, slopeV: m[9]/v,
      })
    }
  }

  // Static districts are extruded polygons. Their upward-facing triangles
  // preserve the real outline, including courtyards. The tunnel is different:
  // its floor, sidewalks and ceiling are an open, two-sided mesh.
  function surfaces(mesh) {
    const {position} = mesh.geometry.attributes
    const a = new Vector3(), b = new Vector3(), c = new Vector3()
    const shell = !!mesh.name
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      b.fromBufferAttribute(position,i+1).applyMatrix4(mesh.matrixWorld)
      c.fromBufferAttribute(position,i+2).applyMatrix4(mesh.matrixWorld)
      const ux = b.x-a.x, uz = b.z-a.z, vx = c.x-a.x, vz = c.z-a.z
      const det = ux*vz - uz*vx
      if (Math.abs(det) < 1e-6 || (shell && det > 0)) continue
      if (Math.min(a.y,b.y,c.y) > 17 && !shell) continue
      if (mesh.parent.name && (det > 0 || Math.abs(det) < .02)) continue
      const solid = shell || !!mesh.parent.name
      add(Math.min(a.x,b.x,c.x), Math.min(a.z,b.z,c.z),
        Math.max(a.x,b.x,c.x), Math.max(a.z,b.z,c.z),
        {x:a.x, z:a.z, ux, uz, vx, vz, det, top:a.y, slopeU:b.y-a.y, slopeV:c.y-a.y,
          bottom:solid ? 0 : a.y - .04})
    }
  }
  // The terrain mesh has holes for the two canals and open tunnel ramps.
  // Bucket shoreline segments by row so a crossing test is cheap on foot.
  const edges = new Map()
  function exclude(points, flip = -1) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i+1)%points.length]
      if (a.y === b.y) continue
      for (let j=cell(Math.min(flip*a.y,flip*b.y)); j<=cell(Math.max(flip*a.y,flip*b.y)); j++) {
        if (!edges.has(j)) edges.set(j, [])
        edges.get(j).push([a.x,flip*a.y,b.x,flip*b.y])
      }
    }
  }
  scene.updateMatrixWorld(true)
  scene.traverse(mesh => {
    if (!mesh.isMesh) return
    if (mesh.isInstancedMesh) return blocks(mesh)
    const g = mesh.geometry
    if (mesh.name === 'Campus grounds') {
      // The sloping library patch also cuts an opening, but is dry land.
      for (const h of g.parameters.shapes.holes) {
        const points = h.getPoints()
        if (points.length > 5) exclude(points)
      }
    } else if (g.type === 'ShapeGeometry' && mesh.position.y > 0) {
      exclude(g.parameters.shapes.getPoints(),1)
    } else if (g.type === 'ShapeGeometry' && mesh.position.y === 0) {
      exclude(g.parameters.shapes.getPoints())
    } else if (g.type === 'BufferGeometry' && !g.index && g.attributes.color) {
      surfaces(mesh)
    }
  })

  function bareFloor(x, z) {
    let dry = true
    for (const [ax,az,bx,bz] of edges.get(cell(z)) ?? []) {
      if ((az>z) !== (bz>z) && x < ax + (z-az)*(bx-ax)/(bz-az)) dry = !dry
    }
    return dry ? groundHeight(x,z) : -Infinity
  }
  function offset(o,x,z,r) {
    const dx=x-o.x, dz=z-o.z
    if (o.det != null) {
      const u=(dx*o.vz-dz*o.vx)/o.det, v=(dz*o.ux-dx*o.uz)/o.det
      if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) return null
      return o.slopeU*u + o.slopeV*v
    }
    const u=dx*o.c+dz*o.s, v=dz*o.c-dx*o.s
    if (Math.abs(u)>o.w+r || Math.abs(v)>o.d+r) return null
    return o.slopeU*u + o.slopeV*v
  }
  function floorAt(x, z, previousY=groundHeight(x,z)) {
    if (x<1 || x>1563 || z<1 || z>1988) return null
    const limit = previousY + stepUp
    let y = bareFloor(x,z)
    if (y > limit) y = -Infinity
    for (const o of near(x,z) ?? []) {
      const dy = offset(o,x,z,0)
      if (dy === null) continue
      const top = o.top + dy
      if (top > y && top <= limit) y = top
    }
    return y > previousY - .55 ? y : null
  }
  function blocked(x, z, bottom, top, radius) {
    for (const o of near(x,z) ?? []) {
      // Check stairs at the contact patch: a wheel or torso can overlap
      // a second low riser before the contact point reaches the first.
      const smallStep = o.top < bottom + .3 && radius >= walkRadius
      const dy = offset(o,x,z,smallStep ? .21 : radius)
      if (dy !== null && o.bottom + dy < top && o.top + dy > bottom) return true
    }
    return false
  }
  function isClear(x,z,y,radius=walkRadius,height=1.62) {
    return y != null && floorAt(x,z,y) != null && !blocked(x,z,y+stepUp,y+height,radius)
  }
  function canRide(state) {
    return state.grounded && isClear(state.x,state.z,state.y,bikeRadius,2)
  }
  function cameraFraction(eye, to) {
    const dx=to.x-eye.x, dy=to.y-eye.y, dz=to.z-eye.z
    const count = Math.ceil(Math.hypot(dx,dy,dz)/.15)
    for (let i=1;i<=count;i++) {
      const t=i/count, x=eye.x+dx*t, y=eye.y+dy*t, z=eye.z+dz*t
      if (bareFloor(x,z)>y-.12 || blocked(x,z,y-.12,y+.12,.16)) return (i-1)/count
    }
    return 1
  }
  function spawn(x=939,z=239,yaw=0) {
    // Landmarks may point inside a building or onto water. Look for a
    // nearby open approach, with the gate as a deterministic fallback.
    for (let d=0;d<=120;d+=2) {
      for (let i=0;i<=d*2;i++) {
        const angle = yaw + Math.PI*2*i/(2*d+1)
        const px = x - Math.sin(angle)*d, pz = z - Math.cos(angle)*d
        const y = floorAt(px,pz)
        if (isClear(px,pz,y,.8,2.1)) return { x:px,y,z:pz,yaw,ground:y,
          speed:0,steer:0,distance:0,vx:0,vz:0,vy:0,grounded:true }
      }
    }
    return {x:939,y:0,z:239,yaw,ground:0,speed:0,steer:0,distance:0,vx:0,vz:0,vy:0,grounded:true}
  }

  // World +Z is south. A camera facing +Z has -X on its right, so a
  // screen-right turn decreases heading. All internal angles are radians.
  function step(state, input, seconds) {
    const {riding,brake,jump,yaw=state.yaw} = input
    const fast = input.fast || input.sprint
    const forward = clamp(input.forward || 0,-1,1), right = clamp(input.right || 0,-1,1)
    const radius = riding ? bikeRadius : walkRadius
    const height = riding ? 2 : 1.62
    if (jump && state.grounded && !riding) {
      state.vy = 4.5
      state.grounded = false
    }
    // Bound displacement even on slow phones and after a hidden tab resumes.
    const dt = clamp(seconds,0,.25)
    const ticks = Math.ceil(dt*75)
    for (let tick=0;tick<ticks;tick++) {
      const h = dt/ticks
      if (riding) {
        const braking = brake || forward < 0
        const target = braking ? 0 : forward * (fast ? 10 : 7)
        const accel = braking ? 6.5 : target > state.speed ? 2.6 : target ? 1.5 : .8
        state.speed = approach(state.speed,target,accel*h)
        state.steer = damp(state.steer,-right * (.55-.027*state.speed),9,h)
        // Let the rider push off sideways when the front wheel meets a
        // wall. Steering alone while parked must not spin the whole bike.
        const push = forward>0 && !braking ? 2.6*forward : 0
        state.yaw += state.steer * Math.max(push, Math.min(4.5, state.speed)) * h
        state.vx = Math.sin(state.yaw)*state.speed
        state.vz = Math.cos(state.yaw)*state.speed
      } else {
        state.steer = 0
        const scale = (fast ? 5.8 : 2.65)/Math.max(1,Math.hypot(forward,right))
        const vx = scale*(forward*Math.sin(yaw) - right*Math.cos(yaw))
        const vz = scale*(forward*Math.cos(yaw) + right*Math.sin(yaw))
        const response = state.grounded ? 12 : 4
        state.vx = damp(state.vx,vx,response,h)
        state.vz = damp(state.vz,vz,response,h)
        if (Math.hypot(state.vx,state.vz)<.01) state.vx=state.vz=0
        if (forward || right) {
          const diff = Math.atan2(vx,vz) - state.yaw
          state.yaw += Math.atan2(Math.sin(diff),Math.cos(diff)) * (1-Math.exp(-16*h))
        }
      }
      const x = state.x, z = state.z
      const dx = state.vx*h, dz = state.vz*h
      const floor = state.ground ?? state.y
      function move(px,pz) {
        const y = floorAt(px,pz,floor)
        if (y == null || blocked(px,pz,y+stepUp,Math.max(y,state.y)+height,radius)) return false
        state.x = px
        state.z = pz
        state.ground = y
        return true
      }
      if (!move(x+dx,z+dz)) {
        if (!dx || !move(x+dx,z)) {
          if (dz) move(x,z+dz)
        }
      }
      const distance = Math.hypot(state.x-x,state.z-z)
      state.distance += distance
      state.speed = distance/h
      const base = state.ground ?? floor
      if (state.grounded) state.y = base
      else {
        state.vy -= 12*h
        if (state.vy>0 && blocked(state.x,state.z,state.y+height,state.y+height+state.vy*h,radius)) state.vy=0
        state.y = Math.max(base,state.y+state.vy*h)
        if (state.y === base) {
          state.grounded = true
          state.vy = 0
        }
      }
    }
    return state
  }
  return { spawn, step, floorAt, isClear, canRide, cameraFraction }
}
