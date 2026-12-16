import { Matrix4, Vector3, MathUtils } from 'three'
import { groundHeight } from './library-grade.js'

const { clamp, damp } = MathUtils
const cell = n => Math.floor(n / 10)
const key = (x, z) => z * 256 + x
// Mingde’s top stair meets a .24 m deck lip in a single .3975 m rise.
const stepUp = .4
const walkRadius = .36, bikeRadius = .44, swimRadius = .30
const floatDepth = .76, shoreReach = .92, bankClimb = 3.08
// Backpedalling is a slow foot-scoot after braking, not a reverse gear.
const reverseDelay = .28, reverseLimit = 1.2, maxEscapeOverlap = .28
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
  // Extract only outside edges of the rendered, triangulated water. Ray
  // parity handles curved canals and the lake island without approximations.
  const waters = [], dryIslands = []
  function registerFootprint(mesh, list) {
    const {index,attributes:{position}} = mesh.geometry
    if (!index) return
    const boundary = new Map(), length=position.count
    function edge(a,b) {
      const id = Math.min(a,b)*length+Math.max(a,b)
      if (!boundary.delete(id)) boundary.set(id,[a,b])
    }
    for (let i=0;i<index.count;i+=3) {
      const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2)
      edge(a,b);edge(b,c);edge(c,a)
    }
    const rows = new Map()
    const a=new Vector3(), b=new Vector3()
    let west=Infinity,east=-Infinity, y=null
    for (const [j,k] of boundary.values()) {
      a.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld)
      b.fromBufferAttribute(position,k).applyMatrix4(mesh.matrixWorld)
      west=Math.min(west,a.x,b.x);east=Math.max(east,a.x,b.x)
      y=Math.round(a.y*1e6)/1e6
      if (Math.abs(a.z-b.z)<1e-7) continue
      const segment=[a.x,a.z,b.x,b.z]
      for(let z=cell(Math.min(a.z,b.z));z<=cell(Math.max(a.z,b.z));z++) {
        if (!rows.has(z)) rows.set(z,[])
        rows.get(z).push(segment)
      }
    }
    if (y!=null) list.push({west,east,rows,y})
  }
  function inside({west,east,rows},x,z) {
    if (x<west || x>east) return false
    let within=false
    for (const [ax,az,bx,bz] of rows.get(cell(z)) ?? []) {
      if ((az>z)!==(bz>z) && x<ax+(z-az)*(bx-ax)/(bz-az)) within=!within
    }
    return within
  }
  function waterAt(x,z) {
    let highest=null
    for (const w of waters) {
      if (inside(w,x,z) && (highest==null || w.y>highest)) highest=w.y
    }
    if (highest!=null && dryIslands.some(f=>f.y>highest+.04 && inside(f,x,z))) return null
    return highest
  }
  scene.updateMatrixWorld(true)
  scene.traverse(mesh => {
    if (!mesh.isMesh) return
    if (mesh.isInstancedMesh) return blocks(mesh)
    const g = mesh.geometry
    if (mesh.material?.userData?.campusWater) registerFootprint(mesh,waters)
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
      if (mesh.name === 'Campus lake island') registerFootprint(mesh,dryIslands)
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
  function offset(o,x,z,r,round=false) {
    const dx=x-o.x, dz=z-o.z
    if (o.det != null) {
      const u=(dx*o.vz-dz*o.vx)/o.det, v=(dz*o.ux-dx*o.uz)/o.det
      if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) return null
      return o.slopeU*u + o.slopeV*v
    }
    const u=dx*o.c+dz*o.s, v=dz*o.c-dx*o.s
    if (Math.abs(u)>o.w+r || Math.abs(v)>o.d+r) return null
    if (round && r && Math.hypot(Math.max(0,Math.abs(u)-o.w),Math.max(0,Math.abs(v)-o.d))>r) return null
    return o.slopeU*u + o.slopeV*v
  }
  function nearestFloor(x,z,limit,minY) {
    if (x<1 || x>1563 || z<1 || z>1988) return null
    let y = bareFloor(x,z)
    if (y > limit) y = -Infinity
    for (const o of near(x,z) ?? []) {
      const dy = offset(o,x,z,0)
      if (dy === null) continue
      const top = o.top + dy
      if (top > y && top <= limit) y = top
    }
    return y > minY ? y : null
  }
  function floorAt(x,z,previousY=groundHeight(x,z)) {
    return nearestFloor(x,z,previousY+stepUp,previousY-.55)
  }
  function rideFloorAt(x,z,previousY) {
    return nearestFloor(x,z,previousY+stepUp,previousY-.71)
  }
  function blocked(x,z,bottom,top,radius,round=false) {
    for (const o of near(x,z) ?? []) {
      // Check stairs at the contact patch: a wheel or torso can overlap
      // a second low riser before the contact point reaches the first.
      const smallStep = o.top < bottom + .3 && radius >= walkRadius
      const dy = offset(o,x,z,smallStep ? .21 : radius,round)
      if (dy !== null && o.bottom + dy < top && o.top + dy > bottom) return true
    }
    return false
  }
  // A bike can inherit a shallow overlap after mounting or when floor
  // clearance changes at a sloped edge. Permit only motion out of that
  // overlap. Don't let a moving bicycle punch through fresh obstacles.
  function overlap(o,x,z,bottom,top,radius) {
    const r = o.top < bottom + .3 ? .21 : radius
    const dy = offset(o,x,z,r,true)
    if (dy === null || o.bottom + dy >= top || o.top + dy <= bottom) return null
    if (o.det != null) return Infinity
    const dx=x-o.x, dz=z-o.z
    const u=Math.abs(dx*o.c+dz*o.s)-o.w, v=Math.abs(dz*o.c-dx*o.s)-o.d
    return r-Math.hypot(Math.max(0,u),Math.max(0,v))-Math.min(0,Math.max(u,v))
  }
  function escapesOverlap(x,z,y,px,pz,nextY,height) {
    const beforeTop=y+height, afterTop=Math.max(y,nextY)+height
    let improving=false
    for (const o of near(px,pz) ?? []) {
      const after=overlap(o,px,pz,nextY+stepUp,afterTop,bikeRadius)
      if (after == null) continue
      const before=overlap(o,x,z,y+stepUp,beforeTop,bikeRadius)
      if (before == null || before > maxEscapeOverlap || after > before + 1e-8) return false
      improving ||= after < before - 1e-8
    }
    return improving
  }
  function isClear(x,z,y,radius=walkRadius,height=1.62) {
    return y != null && floorAt(x,z,y) != null && !blocked(x,z,y+stepUp,y+height,radius)
  }
  function canRide(state) {
    const wet=waterAt(state.x,state.z)
    return state.grounded && (wet==null || state.y>wet+.08) &&
      rideFloorAt(state.x,state.z,state.y)!=null &&
      !blocked(state.x,state.z,state.y+stepUp,state.y+2,bikeRadius,true)
  }
  function canSwimAt(x,z) {
    const wet=waterAt(x,z)
    if (wet==null || blocked(x,z,wet-floatDepth,wet+.59,swimRadius,true)) return false
    const dry=nearestFloor(x,z,wet+.10,wet+.01)
    return dry==null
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

  // Use the nearest face or rounded corner rather than a global X/Z split
  // when a bike glances off diagonal bridge rails and garden edges.
  function slideBike(x,z,dx,dz,floor,height,stateY) {
    const px=x+dx,pz=z+dz
    const y=rideFloorAt(px,pz,floor)
    const candidates=[]
    if (y!=null) for (const o of near(px,pz) ?? []) {
      const depth=overlap(o,px,pz,y+stepUp,Math.max(y,stateY)+height,bikeRadius)
      if (depth == null || !Number.isFinite(depth)) continue
      const u=(px-o.x)*o.c+(pz-o.z)*o.s, v=(pz-o.z)*o.c-(px-o.x)*o.s
      const sideU=Math.abs(u)-o.w, sideV=Math.abs(v)-o.d
      const ax=Math.sign(u)*(sideU>0 || sideU>=sideV ? Math.max(sideU,1e-8) : 0)
      const az=Math.sign(v)*(sideV>0 || sideV>=sideU ? Math.max(sideV,1e-8) : 0)
      const len=Math.hypot(ax,az)
      if (!len) continue
      const nx=(ax*o.c-az*o.s)/len,nz=(ax*o.s+az*o.c)/len
      const into=dx*nx+dz*nz
      if (into < 0) candidates.push([.95*(dx-into*nx),.95*(dz-into*nz)])
    }
    if (dx) candidates.push([dx,0])
    if (dz) candidates.push([0,dz])
    return candidates.filter(([u,v])=>Math.hypot(u,v)>1e-6)
      .sort(([a,b],[c,d])=>(c-a)*dx+(d-b)*dz)
  }

  function continueClimb(state,h) {
    const c=state.shoreClimb
    c.elapsed=Math.min(c.duration,c.elapsed+h)
    const t=c.elapsed/c.duration, ease=t*t*(3-2*t)
    state.y=c.startY+(c.y-c.startY)*ease
    state.swimming=false
    state.speed=state.vx=state.vz=state.vy=0
    if(t===1) {
      state.distance+=Math.hypot(c.x-state.x,c.z-state.z)
      Object.assign(state,{x:c.x,y:c.y,z:c.z,ground:c.y,grounded:true,waterY:null,shoreClimb:null,climbIntent:0})
    }
  }

  // World +Z is south. A camera facing +Z has -X on its right, so a
  // screen-right turn decreases heading. All internal angles are radians.
  function step(state, input, seconds) {
    const {riding,brake,jump,yaw=state.yaw} = input
    const fast = input.fast || input.sprint
    if(jump && state.swimming) state.climbIntent=.38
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
      if (state.climbIntent>0) state.climbIntent=Math.max(0,state.climbIntent-h)
      if (state.shoreClimb) {
        continueClimb(state,h)
        continue
      }
      let longitudinal = 0
      if (riding) {
        const previous = state.backing ? -state.speed : state.speed
        // Use the regular brake before reversing. A brief tap stays a brake,
        // and Space (including the touch brake) never backs the bike up.
        const reversing = state.grounded && forward < -.1 && !brake
        state.reverseHold = reversing && previous <= .015
          ? Math.min(reverseDelay,(state.reverseHold || 0)+h) : 0
        const target = brake ? 0 : forward < 0
          ? (state.reverseHold >= reverseDelay ? reverseLimit*forward : 0)
          : forward * (fast ? 10 : 7)
        const changesDirection = previous * target < 0
        const accel = brake || forward < 0 && !target || changesDirection ? 6.5
          : target < 0 ? 1.7 : target > previous ? 2.6 : target ? 1.5 : .8
        longitudinal = approach(previous,target,accel*h)
        state.steer = damp(state.steer,-right * (.55-.027*Math.abs(longitudinal)),9,h)
        // Forward pressure still lets the rider steer off a contact;
        // the steering sense reverses when walking the bike backward.
        const push = brake ? 0 : (target < 0 ? forward : Math.max(0,forward)*2.6)
        const direction = Math.sign(longitudinal || push)
        state.yaw += direction*state.steer * Math.max(Math.abs(push),Math.min(4.5,Math.abs(longitudinal))) * h
        state.vx = Math.sin(state.yaw)*longitudinal
        state.vz = Math.cos(state.yaw)*longitudinal
      } else {
        state.backing = false
        state.reverseHold = 0
        state.steer = 0
        const scale = (state.swimming ? fast ? 2.36 : 1.52 : fast ? 5.8 : 2.65)/
          Math.max(1,Math.hypot(forward,right))
        const vx = scale*(forward*Math.sin(yaw) - right*Math.cos(yaw))
        const vz = scale*(forward*Math.cos(yaw) + right*Math.sin(yaw))
        const response = state.swimming ? 6 : state.grounded ? 12 : 4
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
      const canEscape = riding && state.grounded && !brake && Math.abs(forward)>.1 &&
        Math.abs(longitudinal) <= 1.25 && (dx !== 0 || dz !== 0)
      function move(px,pz) {
        const wet=waterAt(px,pz)
        const currentWater=state.swimming ? state.waterY : null
        const y = riding ? rideFloorAt(px,pz,floor)
          : currentWater!=null ? nearestFloor(px,pz,currentWater+((state.climbIntent>0&&wet==null)?bankClimb:shoreReach),
            currentWater+(wet==null ? -.43 : .075))
          : floorAt(px,pz,state.waterY!=null ? state.y : floor)
        if (y!=null && (wet==null || y>wet+.075)) {
          if (blocked(px,pz,y+stepUp,Math.max(y,state.y)+height,radius,riding) &&
              (!canEscape || !escapesOverlap(x,z,floor,px,pz,y,height))) return false
          if (currentWater!=null && y>currentWater+shoreReach) {
            // A deliberate climb onto a clean coping never hops a railing or
            // chooses a different shore. Raise along the water side first.
            if (blocked(x,z,state.y+.16,y+height,.23,true) ||
                blocked(px,pz,y+.035,y+height,.29,true)) return false
            state.shoreClimb={x:px,z:pz,y,startY:state.y,elapsed:0,duration:.68}
            return true
          }
          state.x=px
          state.z=pz
          state.ground=y
          if (state.swimming) {
            state.grounded=true
            state.vy=0
          }
          state.swimming=false
          state.waterY=null
          return true
        }
        if (riding || wet==null || !canSwimAt(px,pz)) return false
        const entering = state.waterY==null
        // Never go through a pier or solid railing while falling to water.
        if (entering && state.y>wet+.59 &&
            blocked(px,pz,wet+.59,state.y+height,walkRadius,true)) return false
        state.x=px
        state.z=pz
        state.waterY=wet
        state.ground=null
        state.grounded=false
        return true
      }
      function catchShore() {
        // A floating body hits the edge of a shallow step a little before its
        // centre is over the top. Reach only across that same contact radius.
        if (!state.swimming || state.waterY==null) return false
        const dist=Math.hypot(dx,dz)
        if (dist<1e-5) return false
        for (const reach of [.16,.25,.34,.43]) {
          const px=x+dx*reach/dist,pz=z+dz*reach/dist
          const wet=waterAt(px,pz)
          const y=nearestFloor(px,pz,state.waterY+shoreReach,state.waterY+(wet==null ? -.43 : .075))
          if (y==null || (wet!=null && y<=wet+.075)) continue
          let safe=true
          for (let t=0;t<=1;t+=.25) {
            if (blocked(x+(px-x)*t,z+(pz-z)*t,y+.30,y+height,.28,true)) {
              safe=false
              break
            }
          }
          if (!safe) continue
          state.shoreClimb={x:px,z:pz,y,startY:state.y,elapsed:0,duration:.34}
          return true
        }
        return false
      }
      if (!move(x+dx,z+dz) && !catchShore()) {
        if (riding) {
          for (const [ax,az] of slideBike(x,z,dx,dz,floor,height,state.y)) {
            if (move(x+ax,z+az)) break
          }
        } else if (!dx || !move(x+dx,z)) {
          if (dz) move(x,z+dz)
        }
      }
      const distance = Math.hypot(state.x-x,state.z-z)
      state.distance += distance
      state.speed = distance/h
      if (riding) {
        state.backing = longitudinal < 0 && state.speed > 0
        state.vx = (state.x-x)/h
        state.vz = (state.z-z)/h
      }
      if (state.shoreClimb) {
        continueClimb(state,h)
        continue
      }
      if (state.waterY!=null) {
        const floatY=state.waterY-floatDepth
        if (!state.swimming) {
          state.vy-=12*h
          state.y=Math.max(floatY,state.y+state.vy*h)
          state.swimming=state.y===floatY
          if (state.swimming) {
            const drag=Math.min(.72,(fast?2.36:1.52)/Math.max(.01,state.speed))
            state.vx*=drag
            state.vz*=drag
            state.speed*=drag
          }
        } else state.y=floatY
        if (state.swimming) state.vy=0
        continue
      }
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
  return { spawn, step, floorAt, isClear, canRide, waterAt, canSwimAt, cameraFraction }
}
