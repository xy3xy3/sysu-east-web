import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, InstancedMesh, BoxGeometry, Matrix4 } from 'three'
import { createCampusWorld } from '../src/campus-motion.js'
import { groundHeight } from '../src/library-grade.js'

function run(world, state, seconds, input, hz=60) {
  for (let i=0; i<seconds*hz; i++) world.step(state, { yaw:0, ...input }, 1/hz)
}

test('walk in camera space, jump once, settle on the library grade, then coast to rest', () => {
  const world = createCampusWorld(new Scene())
  const s = world.spawn(878,815,Math.PI)
  run(world,s,1,{forward:1,right:1,yaw:Math.PI})
  assert.ok(s.x>879 && s.z<814 && s.speed<=2.651)
  const origin = s.y
  world.step(s,{jump:true},.15)
  assert.ok(!s.grounded && s.y>origin+.3)
  run(world,s,1,{})
  assert.ok(s.grounded && s.speed===0 && s.y===groundHeight(s.x,s.z))
})

test('bike accelerates, coasts, steers to screen-right and brakes without reversing', () => {
  const world = createCampusWorld(new Scene())
  for (const hz of [20,30,60,90]) {
    const s = world.spawn()
    run(world,s,1,{riding:true,right:1},hz)
    assert.equal(s.yaw,0)
    run(world,s,1,{riding:true,forward:1},hz)
    assert.ok(Math.abs(s.speed-2.6)<1e-5)
    run(world,s,3,{riding:true,forward:1},hz)
    assert.ok(Math.abs(s.speed-7)<1e-5)
    run(world,s,.5,{riding:true,right:1},hz)
    assert.ok(s.x<938.7 && s.speed>6 && s.speed<7 && s.yaw<0)
    run(world,s,2,{riding:true,forward:-1},hz)
    assert.equal(s.speed,0)
  }
})

test('gate risers do not block the bicycle; a wall blocks movement and camera but allows escape', () => {
  const scene = new Scene()
  const mesh = new InstancedMesh(new BoxGeometry(),undefined,6)
  for (let i=0;i<5;i++) {
    mesh.setMatrixAt(i,new Matrix4().makeScale(39-i*.64,.17,12.7-i*.82).setPosition(939,.085+i*.17,253))
  }
  mesh.setMatrixAt(5,new Matrix4().makeScale(45,3,1).setPosition(939,1.5,279))
  scene.add(mesh)
  const w = createCampusWorld(scene)
  const s = w.spawn(937.8,223.1,0)
  assert.ok(w.canRide(s))
  run(w,s,10,{riding:true,forward:1})
  assert.ok(s.z>277 && s.z<278 && s.speed===0)
  const fraction=w.cameraFraction({x:939,y:1.5,z:277},{x:939,y:2,z:281})
  assert.ok(fraction>0 && fraction<.4)
  run(w,s,2,{riding:true,forward:1,right:1})
  assert.ok(s.z<277.4 && s.x<937 && s.speed>1)
  assert.equal(w.isClear(939,279,0),false)
})

test('walk up the Mingde footbridge, over its raised lip and back down the other side', async () => {
  const {buildSkybridge} = await import('../src/skybridge.js')
  const scene = new Scene()
  // Only the lettering uses canvas; keep the actual architecture intact.
  globalThis.document = {createElement: () => ({getContext: () => ({fillRect() {}, fillText() {}})})}
  try { buildSkybridge(scene) } finally { delete globalThis.document }
  const world = createCampusWorld(scene)
  const angle=Math.atan2(30,69), c=Math.cos(angle), s=Math.sin(angle)
  const at=(u,v)=>[822 + u*c + v*s, 1143 + v*c - u*s]
  const visitor=world.spawn(...at(37,-37.75))
  for (const [u,v] of [[0,-37.75],[0,37.75],[-45,37.75]]) {
    const [x,z] = at(u,v)
    for (let i=0; i<1000 && Math.hypot(x-visitor.x,z-visitor.z)>.16; i++) {
      world.step(visitor,{forward:1,yaw:Math.atan2(x-visitor.x,z-visitor.z)},.04)
    }
    assert.ok(Math.hypot(x-visitor.x,z-visitor.z)<.2)
    if (!u) assert.ok(Math.abs(visitor.y-7.05)<.01)
    else assert.ok(visitor.y<.15)
  }
})
