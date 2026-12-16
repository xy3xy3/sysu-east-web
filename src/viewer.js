import { surfaces } from './daylight.js'
import { createCampusSky, CAMPUS_HAZE } from './campus-sky.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildCentral } from './central.js'
import { buildDistricts } from './districts.js'
import { buildGrounds } from './grounds.js'
import { landscape } from './landscape.js'
import { views, tourStops, closeups } from './places.js'
import { buildEastGate } from './east-gate.js'
import { buildSkybridge } from './skybridge.js'
import { buildMonument } from './monument.js'
import { groundHeight } from './library-grade.js'
import { updateCampusReflection } from './water-reflection.js'

const { clamp, degToRad, radToDeg, lerp } = T.MathUtils

export function viewer(canvas, plan, onRender, onStop, initialView = views.overview) {
  const scene = new T.Scene()
  scene.background = createCampusSky()
  scene.fog = new T.Fog(CAMPUS_HAZE, 660, 2050)
  const camera = new T.PerspectiveCamera(40, 1, 2, 5300)
  const display = {antialias:true, powerPreference:'high-performance'}
  // The world has an opaque sky. Preserve per-sample alpha on foliage but
  // don't let the browser un-premultiply the main framebuffer into pale specks.
  const context=canvas.getContext('webgl2',{...display,alpha:false})
  const renderer = new T.WebGLRenderer({canvas,context:context ?? undefined,...display})
  // A neutral filmic shoulder keeps white concrete and yellow surfaces from
  // clipping without grading the whole scene in a separate full-screen pass.
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.NeutralToneMapping
  renderer.toneMappingExposure=1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const sun = new T.DirectionalLight(0xfff3de, 3.10)
  sun.target.position.set(807, 0, 1000)
  sun.position.set(-920, 1280, -380)
  sun.castShadow = true
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const compact = software || innerWidth < 800 || matchMedia('(pointer: coarse)').matches
  if (software) renderer.shadowMap.enabled = false
  const resolution = Math.min(renderer.capabilities.maxTextureSize, compact ? 2048 : 4096)
  sun.shadow.mapSize.set(resolution, resolution)
  Object.assign(sun.shadow.camera, {left: -1160, right: 1160, top: 1030, bottom: -1030, near: 350, far: 3800})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.48
  sun.shadow.bias = -0.00007
  sun.shadow.radius = 2
  scene.add(new T.HemisphereLight(0xe1ebfa, 0xcac1b0, 1.03), sun, sun.target)
  const grass = buildGrounds(scene)
  buildCentral(scene)
  buildDistricts(scene)
  buildEastGate(scene)
  buildSkybridge(scene)
  buildMonument(scene)
  const chooseVegetation = landscape(scene, plan, grass, compact)
  surfaces(scene)

  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 8
  controls.maxDistance = 2070
  controls.minPolarAngle = degToRad(4)
  controls.maxPolarAngle = degToRad(87)
  controls.rotateSpeed = 0.52
  controls.zoomSpeed = 1.16
  controls.screenSpacePanning = false
  const target = controls.target
  let animation, tourIndex, frameId, roaming, roamUI, orbitPose
  let roamMapOpen = false
  let lastRoamUI = -Infinity, pendingRoam
  let recentFrame, averageFrame = 16.7, ratioScale = 1, checkQualityAt = 0
  let shadowAnchor, waterIdleTimer
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  const sunOffset = sun.position.clone().sub(sun.target.position)

  function pixelRatio() {
    const budget = software ? (orbitPose ? 480000 : 850000) : compact ? 1500000 : 2400000
    return Math.min(devicePixelRatio, compact ? 1.35 : 1.6,
      Math.sqrt(budget / (innerWidth * innerHeight))) * (orbitPose ? ratioScale : 1)
  }

  function adaptRoam(now) {
    if (recentFrame != null) {
      const dt = now-recentFrame
      if (dt>4 && dt<500) averageFrame = lerp(averageFrame,dt,.07)
    }
    recentFrame=now
    if (!software && now>=checkQualityAt) {
      const next = clamp(ratioScale + (averageFrame>24 ? -.11 : averageFrame<18.2 ? .05 : 0),.59,1)
      if (next!==ratioScale) {
        ratioScale=next
        renderer.setPixelRatio(pixelRatio())
      }
      checkQualityAt=now+(averageFrame>24 ? 900 : 2400)
    }
  }

  // Orbit keeps its campus-wide shadows. In roaming, recenter the same
  // cached map only after travelling a meaningful distance, not every frame.
  function useShadows(x,z) {
    const local = x!=null && !compact && ratioScale >= (shadowAnchor ? .70 : .83)
    if (!local && !shadowAnchor || local && shadowAnchor &&
        Math.hypot(x-shadowAnchor.x,z-shadowAnchor.z)<44) return
    shadowAnchor=local ? {x,z} : null
    const focus=local ? [x,0,z] : [807,0,1000]
    sun.target.position.set(...focus)
    sun.position.copy(sun.target.position).add(sunOffset)
    const bounds=local ? 110 : 1160
    const height=local ? 110 : 1030
    Object.assign(sun.shadow.camera,{left:-bounds,right:bounds,top:height,bottom:-height})
    sun.shadow.normalBias=local ? .065 : .48
    sun.shadow.bias=local ? -.000012 : -.00007
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate=true
  }

  function pose([x, z, distance, direction, elevation, height]) {
    const angle = degToRad(direction)
    const beta = degToRad(elevation)
    const ground = distance * Math.cos(beta)
    target.set(x, height, z)
    camera.position.set(x + Math.sin(angle) * ground, height + distance * Math.sin(beta), z - Math.cos(angle) * ground)
    controls.update()
  }

  function position() {
    return [
      target.x, target.z, controls.getDistance(),
      radToDeg(Math.atan2(camera.position.x - target.x, target.z - camera.position.z)),
      90 - radToDeg(controls.getPolarAngle()), target.y,
    ]
  }

  function stop() {
    animation = null
    if (tourIndex != null) {
      tourIndex = null
      onStop()
    }
  }

  function fit(view) {
    const result = [...view]
    if (camera.aspect < 0.95) {
      if (view === views.overview) return [940, 520, 804, 0, 35, 0]
      if (view === closeups.bridge) return [841,1140,255,35,44,4]
      if (view === closeups.statue) return [940,499,19,-4,11,4.35]
      if (view === closeups['east-slope'] || view === closeups['west-slope'] || view === closeups.bend) return result
      result[2] *= clamp(0.69 / camera.aspect, 1, 1.65)
    }
    return result
  }
  function transition(view, duration = 1200) {
    const from = position()
    const to = [...view]
    to[3] += Math.round((from[3] - to[3]) / 360) * 360
    animation = { from, to, start: performance.now(), duration }
    invalidate()
  }
  function fly(view, duration = 1200, fitToScreen = true) {
    exitRoam()
    stop()
    transition(fitToScreen ? fit(view) : view, duration)
  }
  function tour() {
    exitRoam()
    if (tourIndex != null) return stop()
    tourIndex = 0
    transition(fit(tourStops[0]), 3400)
  }

  function render(now, allowIdle = true) {
    frameId = null
    clearTimeout(waterIdleTimer)
    waterIdleTimer = undefined
    if (orbitPose) {
      if (roamMapOpen) return
      const pos = roaming.render(camera, now, roamUI.readInput())
      adaptRoam(now)
      chooseVegetation(camera,true,ratioScale<.77)
      useShadows(pos[0],pos[1])
      scene.fog.near = 75
      scene.fog.far = 1045
      updateCampusReflection(renderer,scene,camera,now,undefined,{quality:ratioScale,roaming:true})
      renderer.render(scene, camera)
      if (now - lastRoamUI >= 50) {
        lastRoamUI = now
        onRender(camera, pos, true)
        roamUI.setState(roaming.status())
      }
      invalidate()
      return
    }
    if (animation) {
      const {from, to, start, duration} = animation
      const t = clamp((now - start) / duration, 0, 1)
      const ease = t * t * (3 - 2 * t)
      const next = from.map((v, i) => lerp(v, to[i], ease))
      next[2] += Math.sin(Math.PI * ease) * Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.3
      pose(next)
      if (t === 1) {
        if (tourIndex != null && tourIndex + 1 < tourStops.length) transition(fit(tourStops[++tourIndex]), 5900)
        else stop()
      }
      if (animation) invalidate()
    }
    const dx = clamp(target.x, 90, 1490) - target.x
    const dz = clamp(target.z, 95, 1900) - target.z
    if (dx || dz) {
      camera.position.x += dx
      camera.position.z += dz
      target.x += dx
      target.z += dz
    }
    // Keep low approach views above the sloping paths even when zoomed in.
    const floor = groundHeight(camera.position.x, camera.position.z)
    if (floor > 0 && camera.position.y < floor + 1.6) {
      camera.position.y = floor + 1.6
      controls.update()
    }
    const d = controls.getDistance()
    scene.fog.near = .68 * d + 50
    scene.fog.far = d + 1220
    chooseVegetation(camera,false,false)
    const nearWater=updateCampusReflection(renderer,scene,camera,now,invalidate)
    renderer.render(scene, camera)
    onRender(camera, position())
    if (allowIdle && nearWater && !compact && !reducedMotion.matches && !document.hidden && frameId == null) {
      // Animate ripples on a parked desktop view without requesting another
      // mirror render; the reflection reuses its cached reflection.
      waterIdleTimer=setTimeout(invalidate,1000/12)
    }
  }
  function invalidate() {
    if (frameId == null) frameId = requestAnimationFrame(render)
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = orbitPose ? roamFov() : clamp(40 / camera.aspect, 40, 61)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio())
    renderer.setSize(innerWidth, innerHeight, false)
    invalidate()
  }
  const roamFov = () => camera.aspect < 0.8 ? 70 : 58
  async function enterRoam() {
    if (orbitPose || !roamUI || pendingRoam) return
    const request = {}
    pendingRoam = request
    try {
      if (!roaming) {
        const { createRoaming } = await import('./roaming.js')
        if (pendingRoam !== request) return
        roaming = createRoaming(scene)
      }
    } finally {
      if (pendingRoam === request) pendingRoam = null
    }
    stop()
    orbitPose = {camera: camera.position.clone(), target: target.clone()}
    controls.enabled = false
    ratioScale=1
    recentFrame=undefined
    averageFrame=16.7
    checkQualityAt=performance.now()+1500
    renderer.setPixelRatio(pixelRatio())
    camera.fov = roamFov()
    camera.near = 0.07
    camera.far = 1150
    camera.updateProjectionMatrix()
    roaming.visible(true)
    lastRoamUI = -Infinity
    roamUI.setState(roaming.status())
    invalidate()
  }
  function exitRoam() {
    pendingRoam = null
    if (!orbitPose) return
    roaming.visible(false)
    camera.position.copy(orbitPose.camera)
    target.copy(orbitPose.target)
    orbitPose = null
    roamMapOpen = false
    useShadows()
    renderer.setPixelRatio(pixelRatio())
    controls.enabled = true
    camera.near = 2
    camera.far = 5300
    camera.fov = clamp(40 / camera.aspect, 40, 61)
    camera.updateProjectionMatrix()
    controls.update()
    roamUI.setState({ active: false, mapOpen: false })
    invalidate()
  }
  function setRoamMap(open) {
    if (!orbitPose || roamMapOpen === open) return
    roamMapOpen = open
    roamUI.setState({mapOpen: open})
    roaming.pause()
    invalidate()
  }
  function teleportRoam(x,z) {
    if (!orbitPose || !roamMapOpen || !roaming.teleport(x,z)) return false
    roamUI.setState(roaming.status())
    invalidate()
    return true
  }
  function toggleRoamView() {
    if (!orbitPose) return
    roaming.view()
    roamUI.setState(roaming.status())
  }
  function toggleRide() {
    if (!orbitPose) return
    const notice=roaming.mount()
    if(notice) roamUI.announce(notice)
    roamUI.setState(roaming.status())
  }
  function zoom(by) {
    const view = position()
    view[2] = clamp((animation?.duration === 300 ? animation.to[2] : view[2]) * by, controls.minDistance, controls.maxDistance)
    fly(view, 300, false)
  }
  function north() {
    const view = position()
    view[3] = 180
    fly(view, 890, false)
  }
  function focus(x, z, distance, y = 0) {
    fly([x, z, distance, -18, 29, y * 0.39])
  }
  canvas.addEventListener('dblclick', event => {
    if (orbitPose) return
    const ray = new T.Raycaster()
    ray.setFromCamera({x: event.clientX / innerWidth * 2 - 1, y: 1 - event.clientY / innerHeight * 2}, camera)
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
    if (hit) fly([hit.x, hit.z, controls.getDistance() * 0.55, ...position().slice(3)], 730, false)
  })
  resize()
  pose(fit(initialView))
  controls.addEventListener('start', stop)
  controls.addEventListener('change', invalidate)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(waterIdleTimer)
    else invalidate()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true
    invalidate()
  })
  // Offline capture sets the exact pose independently of the display clock.
  function drawFrame(view) {
    stop()
    pose(view)
    cancelAnimationFrame(frameId)
    render(performance.now(), false)
  }
  return { fly, zoom, north, focus, tour, stop, invalidate, drawFrame,
    isRoaming: () => !!orbitPose, setRoamMap, teleportRoam,
    useRoamUI: ui => { roamUI = ui }, enterRoam, exitRoam, toggleRoamView, toggleRide,
    roamLaugh: () => { if (orbitPose) { roaming.laugh(); roamUI.setState(roaming.status()) } },
    roamSummon: () => {
      if (!orbitPose) return
      roamUI.announce(roaming.summon())
      roamUI.setState(roaming.status())
    },
    roamLook: (dx, dy) => { if (orbitPose) roaming.turn(dx, dy) },
  }
}
