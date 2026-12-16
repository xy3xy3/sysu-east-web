import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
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
