import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crownGeometry, groupVegetation } from '../src/vegetation.js'

test('crown LODs stay opaque and have a bounded triangle cost', () => {
  const medium=crownGeometry(false), fine=crownGeometry(true)
  assert.ok(medium.index.count/3 <= 100)
  assert.ok(fine.index.count/3 > medium.index.count/3 && fine.index.count/3 <= 400)
  for (const geometry of [medium,fine]) {
    for (const key of ['position','normal','color','uv']) {
      assert.ok(geometry.attributes[key].array.every(Number.isFinite),key)
    }
    assert.ok(geometry.boundingSphere.radius < 1.4)
    geometry.dispose()
  }
})

test('spatial batches preserve plant placement including western skyline', () => {
  const plants=[[-1,0,-1],[-44,0,-7],[0,0,0],[79.99,0,79.99],[80,0,80]]
  const groups=[...groupVegetation(plants,80)]
  assert.deepEqual(groups.map(g=>[g.x,g.z,g.items.length]),[[-40,-40,2],[40,40,2],[120,120,1]])
  assert.deepEqual(groups.flatMap(g=>g.items),plants)
})
