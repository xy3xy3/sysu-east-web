import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

const plans = new WeakMap()
const eye = new T.Vector3()
const limits = new T.Frustum()
const viewProjection = new T.Matrix4()

export function campusReflection(scene, y) {
  // Reflector supplies the correctly mirrored camera and oblique near plane.
  // It is a controller only; it never adds a screen-space or world-space mesh.
  const mirror = new Reflector(new T.BufferGeometry(), { textureWidth: 128,
    textureHeight: 128, multisample: 0, clipBias: 0.001 })
  mirror.position.y = y
  mirror.rotation.x = -Math.PI / 2
  mirror.updateMatrixWorld()
  const target = mirror.getRenderTarget()
  target.texture.type = T.UnsignedByteType
  const plan = {
    target, mirror, y, visible: false, rendered: -Infinity, tiles: [], water: [],
    matrix: { value: new T.Matrix4() }, sampler: { value: target.texture },
    amount: { value: 0 }, sky: { value: new T.Color(0xdce8ee) }, worldToMirror: mirror.matrixWorld.clone().invert(),
    lastPose: new T.Matrix4(), lastProjection: new T.Matrix4(),
    compact: window.matchMedia('(max-width: 799px), (pointer: coarse)'),
    dims: new T.Vector2(), clear: new T.Color(), renderer: null,
  }
  if (scene.background?.isColor) plan.sky.value.copy(scene.background)
  plans.set(scene, plan)
  return plan
}

export function trackWater(plan, object) {
  plan.water.push(object)
  // A canal is a very poor fit for one frustum bounding box. Build a small grid
  // from the actual triangles so a look down a dry road usually skips the pass.
  const edge = 56
  const used = new Set()
  object.updateMatrixWorld()
  const { index, attributes: { position } } = object.geometry
  const triangle = new T.Triangle()
  const vertices = [triangle.a, triangle.b, triangle.c]
  const bounds = new T.Box3()
  const box = new T.Box3()
  for (let i = 0, count = index?.count ?? position.count; i < count; i += 3) {
    for (let j = 0; j < 3; j++) vertices[j].fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(object.matrixWorld)
    bounds.setFromPoints(vertices)
    for (let x = Math.floor(bounds.min.x / edge); x <= Math.floor(bounds.max.x / edge); x++) {
      for (let z = Math.floor(bounds.min.z / edge); z <= Math.floor(bounds.max.z / edge); z++) {
        const key = x * 2048 + z
        if (used.has(key)) continue
        box.min.set(x * edge, plan.y - .05, z * edge)
        box.max.set((x + 1) * edge, plan.y + .05, (z + 1) * edge)
        if (!box.intersectsTriangle(triangle)) continue
        used.add(key)
        plan.tiles.push({ bounds: box.clone(), object })
      }
    }
  }
}

export function updateCampusReflection(renderer, scene, camera, now = performance.now(), invalidate, {quality=1, roaming=false} = {}) {
  const plan = plans.get(scene)
  if (!plan || plan.rendering || !camera.isPerspectiveCamera) return false
  camera.updateMatrixWorld()
  eye.setFromMatrixPosition(camera.matrixWorld)
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  limits.setFromProjectionMatrix(viewProjection)
  let viewDistance = Infinity
  if (eye.y > plan.y + .075) {
    for (const { bounds, object } of plan.tiles) {
      if (!object.visible) continue
      const distance = bounds.distanceToPoint(eye)
      if (distance < viewDistance && limits.intersectsBox(bounds)) viewDistance = distance
    }
  }
  const nearby = viewDistance < 340
  if (viewDistance >= (roaming ? 175 : 470)) {
    plan.visible = false
    plan.amount.value = 0
    return false
  }

  if (plan.renderer !== renderer) {
    const gl = renderer.getContext()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    plan.software = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
    plan.renderer = renderer
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      plan.visible = false
      plan.rendered = -Infinity
      plan.amount.value = 0
      invalidate?.()
    })
  }
  const compact = plan.compact.matches || quality < .79
  const interval = plan.software ? 320 : compact ? 125 : 67
  const minInterval = plan.software ? 180 : 30
  renderer.getDrawingBufferSize(plan.dims)
  const scale = Math.min(.5, (plan.software ? 192 : compact ? 320 : 512) / Math.max(plan.dims.x, plan.dims.y, 1))
  const width = Math.max(64, Math.round(plan.dims.x * scale))
  const height = Math.max(64, Math.round(plan.dims.y * scale))
  const current = camera.matrixWorld.elements, prev = plan.lastPose.elements
  const moved = Math.abs(current[12]-prev[12]) + Math.abs(current[13]-prev[13]) + Math.abs(current[14]-prev[14]) > .12
  const turned = Math.abs(current[2]-prev[2]) + Math.abs(current[6]-prev[6]) + Math.abs(current[8]-prev[8]) +
    Math.abs(current[9]-prev[9]) + Math.abs(current[10]-prev[10]) > .004
  const changed = moved || turned || plan.target.width !== width || plan.target.height !== height ||
    !plan.lastProjection.equals(camera.projectionMatrix)
  if (plan.visible && !changed) return nearby
  const delay = (plan.visible ? interval : minInterval) - (now - plan.rendered)
  if (delay > 0) {
    // Orbit renders on demand. The final input frame must not leave behind a
    // stale texture when the camera stops just before the next budgeted pass.
    if (invalidate && !plan.redraw) {
      plan.redraw = setTimeout(() => {
        plan.redraw = 0
        invalidate()
      }, Math.ceil(delay + 1))
    }
    return nearby
  }
  clearTimeout(plan.redraw)
  plan.redraw = 0

  // Keep the scene pass short and clip away everything below the water plane.
  // Cropping the far plane doesn't change x/y projection or the texture's aspect.
  const source = plan.source ??= new T.PerspectiveCamera()
  source.copy(camera, false)
  source.matrixAutoUpdate = source.matrixWorldAutoUpdate = true
  camera.matrixWorld.decompose(source.position, source.quaternion, source.scale)
  source.updateMatrixWorld(true)
  source.far = Math.min(camera.far, Math.max(viewDistance + 190, compact ? 360 : 540))
  source.updateProjectionMatrix()
  const virtualCamera = plan.mirror.getReflectionCamera(source)
  // Reflector writes position/quaternion on this camera, not its matrices.
  virtualCamera.matrixAutoUpdate = virtualCamera.matrixWorldAutoUpdate = true
  virtualCamera.layers.mask = camera.layers.mask
  plan.target.setSize(width, height)

  // Exclude both coplanar surfaces, avoid recursive reflection, use any already
  // built shadows, and leave the main pass's renderer state exactly as it was.
  if (!plan.hidden) {
    plan.hidden = [...plan.water]
    scene.traverse(object => {
      if (object.userData.skipCampusReflection && !plan.hidden.includes(object)) plan.hidden.push(object)
    })
  }
  const visibility = plan.hidden.map(object => object.visible)
  const renderTarget = renderer.getRenderTarget()
  const cubeFace = renderer.getActiveCubeFace()
  const mipLevel = renderer.getActiveMipmapLevel()
  const xr = renderer.xr.enabled
  const shadowAuto = renderer.shadowMap.autoUpdate
  const shadowUpdate = renderer.shadowMap.needsUpdate
  const background = scene.background
  const clearAlpha = renderer.getClearAlpha()
  renderer.getClearColor(plan.clear)
  try {
    for (const object of plan.hidden) object.visible = false
    plan.rendering = true
    renderer.shadowMap.needsUpdate = false
    // The shader already supplies sky. Record only reflected geometry,
    // so the square edge of the offscreen buffer never changes the sky tone.
    scene.background = null
    renderer.setClearColor(0x000000, 0)
    plan.mirror.onBeforeRender(renderer, scene, source)
    plan.matrix.value.copy(plan.mirror.material.uniforms.textureMatrix.value).multiply(plan.worldToMirror)
    plan.lastPose.copy(camera.matrixWorld)
    plan.lastProjection.copy(camera.projectionMatrix)
    if (background?.isColor) plan.sky.value.copy(background)
    plan.amount.value = 1
    plan.visible = true
    plan.rendered = now
  } finally {
    for (let i = 0; i < plan.hidden.length; i++) plan.hidden[i].visible = visibility[i]
    plan.rendering = false
    renderer.xr.enabled = xr
    renderer.shadowMap.autoUpdate = shadowAuto
    renderer.shadowMap.needsUpdate = shadowUpdate
    scene.background = background
    renderer.setClearColor(plan.clear, clearAlpha)
    renderer.setRenderTarget(renderTarget, cubeFace, mipLevel)
  }
  return nearby
}
