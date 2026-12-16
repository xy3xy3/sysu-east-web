import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three'
import { createRoaming } from '../src/roaming.js'

function fixture(scene = new Scene()) {
  const original = globalThis.document
  globalThis.document = { createElement: () => ({
    getContext: () => ({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}),
  }) }
  let roaming
  try {
    roaming = createRoaming(scene)
  } finally {
    globalThis.document=original
  }
  const camera=new PerspectiveCamera(58,16/9,.07,1150)
  let t=0
  return {roaming, camera, advance(input={}, frames=1) {
    for(let f=0;f<frames;f++) roaming.render(camera,t+=1000/60,{forward:0,right:0,...input})
  }}
}

test('summon relocates the existing bicycle to a walkable spot and permits mounting', () => {
  const {roaming,advance}=fixture()
  advance({forward:1},300)
  assert.equal(roaming.status().nearbyBike,false)
  assert.equal(roaming.summon(),'小蓝车已到身边')
  assert.equal(roaming.status().nearbyBike,true)
  roaming.mount()
  assert.equal(roaming.status().riding,true)
  assert.equal(roaming.status().canEmote,false)
  assert.notEqual(roaming.summon(),'小蓝车已到身边')
  roaming.laugh()
  assert.equal(roaming.status().laughing,false)
  roaming.mount()
  assert.equal(roaming.status().riding,false)
})

test('laugh can play and settle or be interrupted without changing locomotion rules', () => {
  const {roaming,advance}=fixture()
  advance()
  roaming.laugh()
  assert.equal(roaming.status().laughing,true)
  advance({},30)
  assert.equal(roaming.status().laughing,true)
  advance({forward:1})
  assert.equal(roaming.status().laughing,false)
  advance({},40)
  roaming.laugh()
  advance({},220)
  assert.equal(roaming.status().laughing,false)
})


test('safe map relocation parks the bike and puts the swimming camera above the true water surface', () => {
  const scene=new Scene()
  const material=new MeshBasicMaterial()
  material.userData.campusWater=true
  const water=new Mesh(new PlaneGeometry(20,20).rotateX(-Math.PI/2),material)
  water.position.set(880,.5,299)
  scene.add(water)
  const {roaming, camera, advance}=fixture(scene)
  advance()
  roaming.mount()
  assert.equal(roaming.status().riding,true)
  assert.equal(roaming.teleport(NaN,501),false)
  assert.equal(roaming.status().riding,true)
  assert.equal(roaming.teleport(631.3,501.85),true)
  assert.equal(roaming.status().riding,false)
  advance()
  assert.equal(roaming.status().swimming,false)
  assert.equal(roaming.teleport(880,299),true)
  assert.equal(roaming.status().swimming,true)
  advance()
  assert.ok(camera.position.y>.5)
  roaming.view()
  advance()
  assert.ok(camera.position.y>.5)
  assert.equal(roaming.teleport(631.3,501.85),true)
  assert.equal(roaming.status().swimming,false)
  advance()
  assert.ok(camera.position.y>.5)
})
