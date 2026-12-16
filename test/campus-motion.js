import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, InstancedMesh, BoxGeometry, CylinderGeometry, Matrix4, Shape, ShapeGeometry, Mesh, Vector2 } from 'three'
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

test('bike accelerates, coasts, steers to screen-right and dedicated brake never reverses', () => {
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
    run(world,s,2,{riding:true,forward:-1,brake:true},hz)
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

function libraryTreeWorld() {
  const scene=new Scene()
  const mesh=new InstancedMesh(new CylinderGeometry(.6,1,1,5,1,true),undefined,1)
  const x=1002, z=750, y=groundHeight(x,z)
  mesh.setMatrixAt(0,new Matrix4().makeScale(.32,6,.32).setPosition(x,y+3,z))
  scene.add(mesh)
  return {world:createCampusWorld(scene),x,z}
}

test('holding back after hitting a library tree rolls the bike out at a walking pace', () => {
  const {world,x,z}=libraryTreeWorld()
  for (const hz of [20,60,90]) {
    const bike=world.spawn(x,z-6,0)
    run(world,bike,4,{riding:true,forward:1},hz)
    const stuck=bike.z
    assert.equal(bike.speed,0)
    assert.ok(stuck>z-1.05 && stuck<z-.86)
    assert.ok(world.canRide(bike),'never enters the tree trunk')
    run(world,bike,.2,{riding:true,forward:-1},hz)
    assert.equal(bike.z,stuck,'short tap does not reverse')
    run(world,bike,1.8,{riding:true,forward:-1},hz)
    assert.ok(bike.z<stuck-1.4)
    assert.ok(bike.backing && bike.speed>1.1 && bike.speed<=1.2+1e-8)
    assert.ok(bike.vz<0 && world.canRide(bike))
    run(world,bike,1.3,{riding:true,brake:true,forward:-1},hz)
    assert.equal(bike.speed,0)
    assert.equal(bike.backing,false)
    const stopped=bike.z
    run(world,bike,.7,{riding:true,brake:true,forward:-1,right:1},hz)
    assert.equal(bike.z,stopped)
  }
})

test('backward input first slows forward motion, then uses only a low-speed reverse', () => {
  const world=createCampusWorld(new Scene())
  const bike=world.spawn()
  run(world,bike,3,{riding:true,forward:1})
  const first=bike.z
  run(world,bike,.55,{riding:true,forward:-1})
  assert.ok(bike.z>first && bike.speed>3 && !bike.backing)
  run(world,bike,.58,{riding:true,forward:-1})
  assert.ok(bike.speed<.1 && !bike.backing)
  run(world,bike,1.4,{riding:true,forward:-1,fast:true})
  assert.ok(bike.backing && bike.speed<=1.2+1e-8)
})

test('a shallow tree overlap can move out but not farther in or through a trunk', () => {
  const {world,x,z}=libraryTreeWorld()
  const state=(oz)=>{
    const y=groundHeight(x,oz)
    return {x,z:oz,y,ground:y,yaw:0,vx:0,vz:0,vy:0,steer:0,speed:0,distance:0,grounded:true}
  }
  const near=state(z-.78)
  assert.ok(!world.canRide(near))
  run(world,near,1,{riding:true,forward:1})
  assert.equal(near.z,z-.78)
  run(world,near,1.3,{riding:true,forward:-1})
  assert.ok(near.z<z-1.2 && world.canRide(near) && near.backing)
  const inside=state(z)
  run(world,inside,3,{riding:true,forward:-1})
  assert.equal(inside.z,z,'cannot move through a solid trunk')
})

test('forward at sprint speed and reverse on slow screens both stop at obstacles', () => {
  const scene=new Scene()
  const mesh=new InstancedMesh(new BoxGeometry(),undefined,2)
  for (const [i,z] of [241,259].entries()) {
    mesh.setMatrixAt(i,new Matrix4().makeScale(20,3,.18).setPosition(939,1.5,z))
  }
  scene.add(mesh)
  const world=createCampusWorld(scene)
  const bike=world.spawn(939,250,0)
  for(let i=0;i<32;i++) world.step(bike,{riding:true,forward:1,fast:true},.25)
  assert.equal(bike.speed,0)
  assert.ok(bike.z>258 && bike.z<258.31 && world.canRide(bike))
  for(let i=0;i<80;i++)world.step(bike,{riding:true,forward:-1},.25)
  assert.equal(bike.speed,0)
  assert.ok(bike.z>241.71 && bike.z<242 && world.canRide(bike))
})

test('reverse recovery does not roll from the bank into water', () => {
  const scene=new Scene()
  const hole=new Shape([new Vector2(930,-248),new Vector2(947,-248),
    new Vector2(947,-252),new Vector2(930,-252)])
  scene.add(new Mesh(new ShapeGeometry(hole).rotateX(-Math.PI/2)))
  const world=createCampusWorld(scene)
  const bike=world.spawn(939,254,0)
  assert.equal(world.floorAt(939,251),null)
  run(world,bike,7,{riding:true,forward:-1})
  assert.ok(bike.z>=252 && bike.z<252.05)
  assert.equal(bike.speed,0)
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
