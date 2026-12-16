import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Color, Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three'
import { campusReflection, trackWater, updateCampusReflection } from '../src/water-reflection.js'

const waterY = -2.8

function fixture(t) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { matchMedia: () => ({ matches: false }) },
  })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'window', before)
    else delete globalThis.window
  })

  const scene = new Scene()
  const background = new Color(0xdce8ee)
  scene.background = background
  const plan = campusReflection(scene, waterY)
  const geometry = new PlaneGeometry(14, 10).rotateX(-Math.PI / 2)
  const water = [[0, 2], [4, -12]].map(([x, z]) => {
    const mesh = new Mesh(geometry)
    mesh.position.set(x, waterY, z)
    scene.add(mesh)
    trackWater(plan, mesh)
    return mesh
  })
  const camera = new PerspectiveCamera(58, 16 / 9, 0.07, 1150)
  camera.position.set(0, 10, 75)
  camera.lookAt(0, 0, 0)

  const previousTarget = {}
  const clearColor = new Color(0x121b4d)
  let clearAlpha = 0.45
  let target = previousTarget
  let face = 2, mip = 1
  const rendered = []
  const renderer = {
    domElement: new EventTarget(),
    xr: { enabled: true },
    shadowMap: { needsUpdate: true, autoUpdate: true },
    state: { buffers: { depth: { setMask() {} } } },
    getContext: () => ({ getExtension: () => null }),
    getDrawingBufferSize: size => size.set(1920, 1080),
    getRenderTarget: () => target,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => mip,
    setRenderTarget(value, nextFace = 0, nextMip = 0) {
      target = value
      face = nextFace
      mip = nextMip
    },
    getClearColor: color => color.copy(clearColor),
    getClearAlpha: () => clearAlpha,
    setClearColor(color, alpha) {
      clearColor.set(color)
      clearAlpha = alpha
    },
    render(reflectedScene, reflectedCamera) {
      assert.equal(reflectedScene, scene)
      assert.equal(reflectedScene.background, null)
      assert.equal(clearColor.getHex(), 0)
      assert.equal(clearAlpha, 0)
      assert.ok(water.every(mesh => !mesh.visible), 'both coplanar surfaces must be hidden')
      assert.equal(target, plan.target)
      assert.equal(renderer.xr.enabled, false)
      assert.deepEqual(renderer.shadowMap, { needsUpdate: false, autoUpdate: false })
      rendered.push({
        eye: new Vector3().setFromMatrixPosition(reflectedCamera.matrixWorld),
        above: new Vector3(0, waterY + 0.6, 0).project(reflectedCamera).z,
        below: new Vector3(0, waterY - 0.6, 0).project(reflectedCamera).z,
      })
    },
  }
  function frame(now, invalidate, options) {
    const nearby = updateCampusReflection(renderer, scene, camera, now, invalidate, options)
    assert.equal(scene.background, background)
    assert.equal(clearColor.getHex(), 0x121b4d)
    assert.equal(clearAlpha, 0.45)
    assert.ok(water.every(mesh => mesh.visible))
    assert.equal(target, previousTarget)
    assert.equal(face, 2)
    assert.equal(mip, 1)
    assert.equal(renderer.xr.enabled, true)
    assert.deepEqual(renderer.shadowMap, { needsUpdate: true, autoUpdate: true })
    return nearby
  }
  return { camera, frame, plan, rendered, renderer }
}

test('shared water pass mirrors the actual view and clips geometry below the water', t => {
  const { camera, frame, plan, rendered } = fixture(t)
  assert.equal(frame(0), true)
  assert.equal(rendered.length, 1)
  assert.equal(plan.target.width, 512)
  assert.equal(plan.target.height, 288)
  for (const { eye, above, below } of rendered) {
    assert.ok(Math.abs(eye.y - (2 * waterY - camera.position.y)) < 1e-9)
    assert.ok(above > -1 && below < -1, 'the mirrored near plane must clip submerged geometry')
  }
  assert.equal(plan.amount.value, 1)
  const matrix = plan.matrix.value.clone()
  camera.position.x += 3
  camera.lookAt(0, 0, 0)
  frame(12)
  assert.equal(rendered.length, 1, 'cache the matching matrix while throttled')
  assert.ok(plan.matrix.value.equals(matrix))
  frame(91)
  assert.equal(rendered.length, 2)
  assert.equal(rendered[1].eye.x, camera.position.x)
  assert.ok(!plan.matrix.value.equals(matrix), 'moving the viewer must change the reflected texture projection')
})

test('still and invisible water skip rendering, while GPU context restore refreshes the cache', t => {
  const { camera, frame, plan, rendered, renderer } = fixture(t)
  let invalidated = 0
  const invalidate = () => invalidated++
  frame(0, invalidate)
  for (let i = 1; i <= 6; i++) frame(i * 120, invalidate)
  assert.equal(rendered.length, 1)
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(invalidated, 1)
  assert.equal(plan.amount.value, 0)
  frame(800, invalidate)
  assert.equal(rendered.length, 2)
  camera.lookAt(0, 12, 100)
  assert.equal(frame(900), false)
  assert.equal(plan.amount.value, 0)
  camera.position.y = waterY - 0.2
  camera.lookAt(0, 0, 0)
  assert.equal(frame(1000), false)
  assert.equal(rendered.length, 2)
})

test('roaming skips distant water and shares the compact reflection budget under load', t => {
  const { camera, frame, plan, rendered }=fixture(t)
  camera.position.z=250
  camera.lookAt(0,0,0)
  assert.equal(frame(0,undefined,{roaming:true}),false)
  assert.equal(rendered.length,0)
  camera.position.z=80
  camera.lookAt(0,0,0)
  assert.equal(frame(160,undefined,{roaming:true,quality:.65}),true)
  assert.equal(rendered.length,1)
  assert.equal(plan.target.width,320)
  assert.equal(plan.target.height,180)
  camera.position.x+=3
  camera.lookAt(0,0,0)
  frame(240,undefined,{roaming:true,quality:.65})
  assert.equal(rendered.length,1)
})
