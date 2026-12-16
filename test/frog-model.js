import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Raycaster, Vector3 } from 'three'
import { createCampusBike } from '../src/campus-bike.js'
import { createFrog } from '../src/frog.js'

function pose(frog, options) {
  frog.update(options)
  frog.root.updateMatrixWorld(true)
  const meshes = []
  frog.root.traverseVisible(o => {
    if (!o.isMesh) return
    const {position, normal} = o.geometry.attributes
    assert.ok(o.matrixWorld.elements.every(Number.isFinite))
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
    // Raycasting animated vertices needs fresh bounds even when culling is off.
    o.geometry.computeBoundingSphere()
    meshes.push(o)
  })
  return meshes
}

test('first-person keeps the belly visible and hides only the head; switching back restores it', () => {
  const frog = createFrog()
  const front = y => new Raycaster(new Vector3(0,y,1), new Vector3(0,0,-1))
  for (const firstPerson of [false,true,false]) {
    const meshes = pose(frog, {firstPerson})
    assert.ok(front(.8).intersectObjects(meshes,false).length, 'missing torso')
    assert.equal(front(1.45).intersectObjects(meshes,false).length > 0, !firstPerson)
  }
})

test('animated limbs remain finite while reversing, sidestepping and jumping', () => {
  const frog = createFrog()
  for (const [strideForward,strideRight] of [[-1,0],[0,1],[0,-1]]) {
    for (let i=0; i<8; i++) {
      pose(frog, {firstPerson:true, phase:i*Math.PI/4, speed:4.6, airborne:i<4,
        strideForward, strideRight})
    }
  }
})

test('both views keep hands at the bars and feet on the pedals while steering', () => {
  const frog = createFrog(), bike = createCampusBike()
  const up = new Vector3(0,1,0), down = new Vector3(0,-1,0)
  for (let i=0; i<16; i++) {
    const phase = Math.PI*i/8
    bike.update({distance:phase/2.02, phase, steer:.55*Math.cos(phase)})
    for (const firstPerson of [false,true]) {
      const meshes = pose(frog, {bikePose:bike.pose, phase, firstPerson, speed:5})
      for (const [i,grip] of bike.pose.grips.entries()) {
        const ray = new Raycaster(grip.clone().addScaledVector(up,.12), down, 0, .15)
        const hand = i ? 'leftHand' : 'rightHand'
        assert.ok(ray.intersectObjects(meshes,false).some(hit => hit.object.name === hand), hand)
      }
      for (const [i,pedal] of bike.pose.pedals.entries()) {
        const ray = new Raycaster(pedal.clone().addScaledVector(down,.05), up, 0, .09)
        const foot = i ? 'leftFoot' : 'rightFoot'
        assert.ok(ray.intersectObjects(meshes,false).some(hit => hit.object.name === foot), foot)
      }
    }
  }
})

test('belly laugh deforms the face through both beats and restores the same rest geometry', () => {
  const frog=createFrog()
  const body=frog.root.getObjectByName('fullBody')
  const teeth=frog.root.getObjectByName('laughTeeth')
  pose(frog,{})
  const positions=body.geometry.getAttribute('position')
  const rest=Array.from(positions.array)
  const version=positions.version
  pose(frog,{time:.14})
  assert.equal(positions.version,version)
  for (const t of [.66,1.4,1.97,2.66]) {
    pose(frog,{time:t,laughTime:t})
    assert.ok(positions.array.some((value,i)=>value!==rest[i]))
    if(t===.66 || t===2.66) assert.equal(teeth.visible,true)
  }
  pose(frog,{time:3.3})
  assert.equal(teeth.visible,false)
  assert.deepEqual(Array.from(positions.array),rest)
})

test('emote and swim share the face safely across view and riding transitions', () => {
  const frog = createFrog(), bike = createCampusBike()
  const body = frog.root.getObjectByName('fullBody')
  const torso = frog.root.getObjectByName('torso')
  const teeth = frog.root.getObjectByName('laughTeeth')
  assert.ok(body?.isMesh && torso?.isMesh && teeth?.isMesh)
  pose(frog, {})
  const neutral = body.geometry.getAttribute('position').array.slice()

  // The whole 3.2-second emote, through breath and both beats.
  let openFrames = 0
  for (let i=0; i<=80; i++) {
    const time = i*.04
    const meshes = pose(frog, {time, laughTime:time})
    if (meshes.includes(teeth)) openFrames++
  }
  assert.ok(openFrames>20, 'the laugh should show teeth while the mouth is open')
  assert.equal(teeth.visible,false)
  assert.deepEqual(body.geometry.getAttribute('position').array,neutral)

  const checkNotDrawingTeeth = options => assert.ok(!pose(frog,options).includes(teeth))
  // Start each path mid-emote to catch stale teeth/transforms on early returns.
  const laugh = {time:.69,laughTime:.69}
  const startLaugh = () => assert.ok(pose(frog,laugh).includes(teeth))
  startLaugh()
  checkNotDrawingTeeth({...laugh,firstPerson:true})
  checkNotDrawingTeeth({time:.71})
  assert.deepEqual(body.geometry.getAttribute('position').array,neutral)
  startLaugh()
  checkNotDrawingTeeth({...laugh,airborne:true})
  startLaugh()
  for (let i=0; i<16; i++) {
    const phase = i*Math.PI/8
    bike.update({phase,steer:.52*Math.cos(phase)})
    for (const firstPerson of [true,false]) {
      checkNotDrawingTeeth({...laugh,bikePose:bike.pose,firstPerson,phase})
    }
  }
  startLaugh()
  for (const firstPerson of [true,false,true,false]) {
    for (const swimPhase of [null,0,.4,1.2,2.4,3.6,4.9,6.2]) {
      const meshes = pose(frog,{...laugh,swimming:true,swimPhase,firstPerson})
      assert.ok(!meshes.includes(teeth))
      assert.equal(meshes.includes(body),!firstPerson)
      assert.ok(!meshes.includes(torso))
      for (const side of ['left','right']) {
        assert.ok(meshes.some(mesh => mesh.name===side+'Hand'))
        assert.equal(meshes.some(mesh => mesh.name===side+'Foot'),!firstPerson)
      }
    }
  }
  checkNotDrawingTeeth({time:4.192})
  assert.deepEqual(body.geometry.getAttribute('position').array,neutral)
})

// Join identical vertices before finding open edges: seams in the UV chart
// are not physical holes. A 10 μm grid tolerates normal float rounding.
function openVertices(geometry) {
  const position=geometry.getAttribute('position'), index=geometry.getIndex()
  const weld=new Map(), points=[], vertexIds=[], uses=new Map()
  for(let i=0; i<position.count; i++) {
    const v=new Vector3().fromBufferAttribute(position,i)
    const key=v.toArray().map(x=>Math.round(x*1e5)).join(',')
    if(!weld.has(key)) {
      weld.set(key,points.length)
      points.push(v)
    }
    vertexIds.push(weld.get(key))
  }
  const tally=(a,b)=>{
    const key=Math.min(a,b)*points.length+Math.max(a,b)
    uses.set(key,(uses.get(key)||0)+1)
  }
  for(let i=0; i<(index?.count ?? position.count); i+=3) {
    const a=vertexIds[index ? index.getX(i) : i]
    const b=vertexIds[index ? index.getX(i+1) : i+1]
    const c=vertexIds[index ? index.getX(i+2) : i+2]
    if(a===b || b===c || a===c) continue
    tally(a,b); tally(b,c); tally(c,a)
  }
  const rim=new Set()
  for(const [key,n] of uses) if(n===1) {
    rim.add(Math.floor(key/points.length))
    rim.add(key%points.length)
  }
  return [...rim].map(i=>points[i])
}

test('head and body skin stay joined as the cheeks and throat deform', () => {
  const frog=createFrog(), body=frog.root.getObjectByName('fullBody')
  for(const time of [0,.3,.5,.69,1.37,1.96,2.23,2.62,3.19,3.29]) {
    pose(frog,{time,laughTime:time})
    // Intentional tiny end-caps at the crown and belly are outside this band.
    assert.ok(!openVertices(body.geometry).some(p=>p.y>1.06 && p.y<1.48),
      `unexpected split in the cheeks/throat at ${time}s`)
  }
})

test('open eyes follow the head without a gap around the outer rim', () => {
  const frog=createFrog(), bike=createCampusBike()
  const body=frog.root.getObjectByName('fullBody')
  bike.update({phase:1.4,steer:.48})
  const ray=new Raycaster(), direction=new Vector3(), q=new Quaternion()
  for(const options of [{},{speed:4.6,phase:1.4},{bikePose:bike.pose},
    {swimming:true},{swimming:true,swimPhase:1.17},{swimming:true,swimPhase:4.63}]) {
    const meshes=pose(frog,options)
    for(const name of ['leftEye','rightEye']) {
      const eye=frog.root.getObjectByName(name)
      assert.ok(meshes.includes(eye),`${name} missing with eyes open`)
      eye.geometry.computeBoundingBox()
      const {min,max}=eye.geometry.boundingBox
      const cx=(min.x+max.x)/2, cy=(min.y+max.y)/2
      // Ignore the tiny hole at the centre of a radial lens mesh.
      const rim=openVertices(eye.geometry).filter(p=>
        Math.hypot((p.x-cx)/(max.x-cx),(p.y-cy)/(max.y-cy))>.65)
      assert.ok(rim.length>=12,`${name} has no outer rim to check`)
      direction.set(0,0,1).applyQuaternion(eye.parent.getWorldQuaternion(q))
      const inverse=direction.clone().negate()
      for(const p of rim) {
        ray.set(eye.localToWorld(p).addScaledVector(direction,.2),inverse)
        const [hit]=ray.intersectObject(body,false)
        // Allow a few millimetres for surface tesselation and the thin rim.
        assert.ok(hit && Math.abs(hit.distance-.2)<.009,
          `${name} detached from the head shell`)
      }
    }
  }
})
