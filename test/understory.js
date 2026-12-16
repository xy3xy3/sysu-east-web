import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, IcosahedronGeometry, InstancedMesh,
  Matrix4, MeshLambertMaterial, PerspectiveCamera, Scene } from 'three'
import { createUnderstoryGeometries, groundcoverLayout, installGroundcover } from '../src/understory.js'
import { createCampusWorld } from '../src/campus-motion.js'

test('both groundcover meshes are finite, low-poly and render without transparency', () => {
  const [shrub, grass] = createUnderstoryGeometries()
  assert.ok(shrub.index.count / 3 <= 170)
  assert.ok(grass.index.count / 3 <= 74)
  for(const geo of [shrub,grass]) {
    assert.ok(geo.index && geo.attributes.normal.array.every(Number.isFinite))
    assert.equal(geo.attributes.position.count,geo.attributes.color.count)
    assert.ok(geo.boundingSphere.radius < .82)
  }
})

test('understory placement is reproducible and keeps the full plant clear of paths', () => {
  const trunks = Array.from({length:300},(_,i)=>[890+i%50,2,443+Math.floor(i/50),.27,4,.27,0])
  const mask = (x,z) => x>=880 && x<=950 && z>=430 && z<=460 && Math.abs(x-911)>1
  const layout = groundcoverLayout(trunks,()=>2,mask)
  assert.deepEqual(layout,groundcoverLayout(trunks,()=>2,mask))
  assert.ok(layout.every(patches=>patches.length))
  for(const items of layout) for(const [x,y,z,w,,d] of items) {
    const r = .55*Math.max(w,d)+.10
    assert.ok(mask(x-r,z) && mask(x+r,z) && mask(x,z-r) && mask(x,z+r))
    assert.ok(y>2)
  }
})

test('plant detail swaps old hedge draw without replacing its collision geometry', () => {
  const scene=new Scene(), mat=new MeshLambertMaterial({vertexColors:true,side:DoubleSide})
  const old=new InstancedMesh(new IcosahedronGeometry(.5,1),new MeshLambertMaterial(),1)
  old.setColorAt(0,mat.color)
  old.setMatrixAt(0,new Matrix4().makeScale(2,2,2).setPosition(939,1,257))
  scene.add(old)
  const a=createCampusWorld(scene)
  const update=installGroundcover(scene,[[943,2,261,.3,4,.3,0]],()=>0,()=>true,mat,
    (parent,geo,material,items)=>{
      const mesh=new InstancedMesh(geo,material,items.length)
      items.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,new Matrix4().makeScale(w,h,d).setPosition(x,y,z)))
      mesh.computeBoundingSphere();parent.add(mesh);return mesh
    },false)
  const camera=new PerspectiveCamera()
  camera.position.set(939,1,253);camera.lookAt(939,1,259);update(camera,true,false)
  assert.equal(old.visible,false)
  const replacement=scene.children.find(o=>o.name.startsWith('Detailed hedge'))
  assert.ok(replacement.visible)
  assert.equal(replacement.instanceMatrix,old.instanceMatrix)
  assert.equal(replacement.instanceColor,old.instanceColor)
  const b=createCampusWorld(scene)
  for(let x=933;x<947;x+=.13) for(let z=250;z<265;z+=.17) {
    assert.equal(b.floorAt(x,z),a.floorAt(x,z))
    assert.equal(b.isClear(x,z,0),a.isClear(x,z,0))
  }
  camera.position.set(1100,300,410);update(camera,false,false)
  assert.equal(old.visible,true)
  assert.equal(replacement.visible,false)
  assert.ok(!scene.children.some(o => /^Campus (grass|understory)/.test(o.name) && o.visible))
})
