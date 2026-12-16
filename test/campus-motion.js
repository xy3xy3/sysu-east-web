import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, InstancedMesh, BoxGeometry, CylinderGeometry, Matrix4, Vector3, Shape, Path, ShapeGeometry, Mesh, Vector2 } from 'three'
import { createCampusWorld } from '../src/campus-motion.js'
import { buildBridges } from '../src/bridges.js'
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
  assert.ok(s.z>277.8 && s.z<278.07 && s.speed===0)
  const fraction=w.cameraFraction({x:939,y:1.5,z:277},{x:939,y:2,z:281})
  assert.ok(fraction>0 && fraction<.4)
  run(w,s,2,{riding:true,forward:1,right:1})
  assert.ok(s.z<278.09 && s.x<937 && s.speed>1)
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
    assert.ok(stuck>z-.85 && stuck<z-.70)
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
  const near=state(z-.65)
  assert.ok(!world.canRide(near))
  run(world,near,1,{riding:true,forward:1})
  assert.equal(near.z,z-.65)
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
  assert.ok(bike.z>258 && bike.z<258.48 && world.canRide(bike))
  for(let i=0;i<80;i++)world.step(bike,{riding:true,forward:-1},.25)
  assert.equal(bike.speed,0)
  assert.ok(bike.z>241.53 && bike.z<242 && world.canRide(bike))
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

test('the real west canal bridge shoulder clears toward the roadway and keeps the rail solid', () => {
  const scene=new Scene(), boxes=[]
  buildBridges((x,y,z,w,h,d,color,yaw=0,pitch=0)=>{
    boxes.push(new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeRotationX(pitch))
      .scale(new Vector3(w,h,d)).setPosition(x,y+groundHeight(x,z),z))
  })
  const mesh=new InstancedMesh(new BoxGeometry(),undefined,boxes.length)
  boxes.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh)
  const world=createCampusWorld(scene)
  for(const [x,z] of [[630,501],[633,502]]) {
    const y=world.floorAt(x,z,.6)
    const bike={x,y,z,ground:y,yaw:-Math.PI/2+.15,speed:0,vx:0,vz:0,vy:0,steer:0,distance:0,grounded:true}
    assert.ok(world.canRide(bike))
    run(world,bike,3,{riding:true,forward:1})
    assert.ok(bike.distance>10 && bike.speed>3)
    assert.ok(bike.x<x-10 && world.canRide(bike))
  }
  const x=630,z=501,y=world.floorAt(x,z,.6)
  const bike={x,y,z,ground:y,yaw:0,speed:0,vx:0,vz:0,vy:0,steer:0,distance:0,grounded:true}
  run(world,bike,3,{riding:true,forward:1,fast:true})
  assert.ok(bike.z<503.1,'bike cannot jump the south rail')
  assert.ok(bike.speed<.02,'a glancing contact may creep along the rail, but not through it')
})

function waterFixture({height=-2.8,island=false,islandCap=false,bank=false,pier=false,landing=false,rail=false}={}) {
  const scene=new Scene()
  const outline=[[925,240],[955,240],[955,249],[955,260],[925,260],[925,251]]
  const ring=(pts)=>pts.map(([x,z])=>new Vector2(x,-z))
  if(height<0) {
    const dry=new Shape(ring([[900,200],[970,200],[970,290],[900,290]]))
    dry.holes.push(new Path(ring(outline)))
    const land=new Mesh(new ShapeGeometry(dry).rotateX(-Math.PI/2))
    land.name='Campus grounds';scene.add(land)
  }
  const basin=new Shape(ring(outline))
  if(island) basin.holes.push(new Path(ring([[935,250],[941,250],[941,254],[935,254]])))
  const wet=new Mesh(new ShapeGeometry(basin).rotateX(-Math.PI/2))
  wet.material.userData.campusWater=true
  wet.position.y=height
  scene.add(wet)
  if(bank||pier) {
    const mesh=new InstancedMesh(new BoxGeometry(),undefined,1)
    if(bank)mesh.setMatrixAt(0,new Matrix4().makeScale(10,1,.25).setPosition(939,.5,240.1))
    else mesh.setMatrixAt(0,new Matrix4().makeScale(3,3,.5).setPosition(939,height-.05,250))
    scene.add(mesh)
  }
  if (islandCap) {
    const cap=new Mesh(new ShapeGeometry(new Shape(ring([[935,250],[941,250],[941,254],[935,254]]))).rotateX(-Math.PI/2))
    cap.name='Campus lake island'
    scene.add(cap)
  }
  if (landing) {
    const mesh=new InstancedMesh(new BoxGeometry(),undefined,rail?2:1)
    mesh.setMatrixAt(0,new Matrix4().makeScale(4,1.62,2.5).setPosition(939,-2.89,251.25))
    if (rail) mesh.setMatrixAt(1,new Matrix4().makeScale(4.4,.91,.04).setPosition(939,-1.625,249.96))
    scene.add(mesh)
  }
  return createCampusWorld(scene)
}

test('water query follows rendered height and keeps a lake island out of the swimming mask', () => {
  for (const height of [-2.8,.25]) {
    const world=waterFixture({height,island:true})
    assert.ok(Math.abs(world.waterAt(939,245)-height)<1e-8)
    assert.ok(world.canSwimAt(939,245))
    assert.equal(world.waterAt(937,252),null)
    assert.equal(world.waterAt(939,264),null)
    assert.equal(world.canSwimAt(939,264),false)
  }
})

test('walk off an actual canal edge, fall and float at water level; swimming stays bounded', () => {
  const world=waterFixture()
  const s=world.spawn(939,237,0)
  run(world,s,2,{forward:1})
  assert.ok(s.swimming)
  assert.equal(s.grounded,false)
  assert.ok(Math.abs(s.waterY+2.8)<1e-8)
  assert.ok(Math.abs(s.y-(-2.8-.76))<1e-8)
  run(world,s,1,{forward:1,fast:true})
  assert.ok(s.speed>=2.2 && s.speed<=2.36+1e-8)
  const bike=world.spawn(939,237,0)
  run(world,bike,4,{riding:true,forward:1,fast:true})
  assert.equal(bike.swimming,false)
  assert.ok(bike.z<240&&bike.speed===0)
})

test('swim ignores submerged floor but does not pass through a pier', () => {
  const world=waterFixture({pier:true})
  const s=world.spawn(939,237,0)
  run(world,s,11,{forward:1})
  assert.ok(s.swimming && s.z>249 && s.z<249.46)
  assert.equal(s.speed,0)
  assert.equal(world.canSwimAt(939,250),false)
})

test('a swim exits an open high bank with explicit climb but never through a rail', () => {
  for(const bank of [false,true]) {
    const world=waterFixture({bank})
    const s=world.spawn(939,234,Math.PI)
    Object.assign(s,{x:939,y:-3.56,z:240.04,waterY:-2.8,ground:null,grounded:false,swimming:true})
    run(world,s,1,{forward:1,yaw:Math.PI})
    assert.ok(s.swimming && s.z>=240)
    world.step(s,{forward:1,yaw:Math.PI,jump:true},1/60)
    run(world,s,1.2,{forward:1,yaw:Math.PI})
    if (bank) assert.ok(s.swimming && s.z>=240)
    else assert.ok(s.grounded && !s.swimming && s.waterY==null && s.z<239.9)
  }
})

test('only the explicitly rendered lake island masks otherwise overlapping water', () => {
  const world=waterFixture({islandCap:true})
  assert.equal(world.waterAt(937,252),null)
  assert.equal(world.canSwimAt(937,252),false)
  assert.equal(world.waterAt(943,252),-2.8)
})

test('a shallow floating-to-deck step cannot cross a thin railing', () => {
  for(const rail of [false,true]){
    const world=waterFixture({landing:true,rail})
    const s=world.spawn(939,236,0)
    Object.assign(s,{x:939,y:-3.56,z:248.7,waterY:-2.8,ground:null,grounded:false,swimming:true})
    run(world,s,1.7,{forward:1})
    if(rail){
      assert.ok(s.swimming && s.z<250)
      assert.ok(Math.abs(s.y+3.56)<1e-8)
    }else assert.ok(s.grounded && s.z>250 && Math.abs(s.y+2.08)<1e-5)
  }
})

test('Pearl River surface is above the flat shore, but a swimmer can wade out', () => {
  const world=waterFixture({height:.25})
  const s=world.spawn(939,237,0)
  Object.assign(s,{x:939,y:-.51,z:240.55,waterY:.25,ground:null,grounded:false,swimming:true})
  run(world,s,2,{forward:1,yaw:Math.PI})
  assert.ok(s.grounded && !s.swimming && s.z<239 && s.y===0)
})
