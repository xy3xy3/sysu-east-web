import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Scene } from 'three'
import { createRoaming } from '../src/roaming.js'

function fixture() {
  const original = globalThis.document
  globalThis.document = { createElement: () => ({
    getContext: () => ({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}),
  }) }
  let roaming
  try {
    roaming = createRoaming(new Scene())
  } finally {
    globalThis.document=original
  }
  const camera=new PerspectiveCamera(58,16/9,.07,1150)
  let t=0
  return {roaming, advance(input={}, frames=1) {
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
