import * as T from 'three'
import { canopy, waterSurface } from './daylight.js'
import { groupVegetation } from './vegetation.js'
import { installGroundcover } from './understory.js'
import { createLeafCanopies } from './tree-leaf-geometry.js'
import { tunnelClearance } from './tunnel.js'
import { groundHeight, onTrail } from './library-grade.js'

const lawn = 0x98bf69
const pi = Math.PI
const dummy = new T.Object3D()
const color = new T.Color()

// Keep the planted areas and skyline identical on every visit.
let seed = 1924
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}

function instances(scene, geometry, material, items, cast = true) {
  const mesh = new T.InstancedMesh(geometry, material, items.length)
  mesh.receiveShadow = true
  mesh.castShadow = cast
  items.forEach(([x, y, z, w, h, d, rotation, tint], i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.y = rotation
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    if (tint) mesh.setColorAt(i, color.set(tint))
  })
  mesh.computeBoundingSphere()
  scene.add(mesh)
  return mesh
}

// Satellite pixels (u,v) correspond to about (u / .404, (v - 32) / .404)
// on the plan, using the library, west track and dormitory roundabout.
const shore = new T.SplineCurve([
  [-1000, 2370], [-500, 1480], [-260, 1160], [80, 661],
  [277, 393], [490, 213], [715, 80], [1030, -78], [1270, -136], [1630, -75],
  [2180, 145], [2700, 390], [3700, 570],
].map(([x, z]) => new T.Vector2(x, z))).getPoints(100)

function riverEdge(x) {
  const i = shore.findIndex(p => p.x > x)
  if (i < 1) return 3000
  const a = shore[i - 1], b = shore[i]
  return T.MathUtils.mapLinear(x, a.x, b.x, a.y, b.y)
}

export function drawBanks(ctx) {
  ctx.fillStyle = '#85c6e2'
  ctx.beginPath()
  for (const p of shore) ctx.lineTo(p.x, p.y)
  for (let i = shore.length - 1; i >= 0; i--) ctx.lineTo(shore[i].x - 175, shore[i].y - 218)
  ctx.fill()
}


function contactShade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const ramp = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
  ramp.addColorStop(0, 'rgba(7, 36, 31, 0.55)')
  ramp.addColorStop(0.5, 'rgba(7, 36, 31, 0.24)')
  ramp.addColorStop(1, 'rgba(7, 36, 31, 0)')
  ctx.fillStyle = ramp
  ctx.fillRect(0, 0, 64, 64)
  return new T.MeshBasicMaterial({map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false})
}

function surroundings(scene) {
  const outer = new T.Shape([
    new T.Vector2(-5000,-5000), new T.Vector2(5000,-5000),
    new T.Vector2(5000,5000), new T.Vector2(-5000,5000),
  ])
  outer.holes.push(new T.Path([
    new T.Vector2(1,-1), new T.Vector2(1563,-1),
    new T.Vector2(1563,-1988), new T.Vector2(1,-1988),
  ]))
  const grass = new T.Mesh(new T.ShapeGeometry(outer), new T.MeshLambertMaterial({ color: lawn }))
  grass.rotation.x = -pi / 2
  grass.position.y = -0.3
  grass.receiveShadow = true
  scene.add(grass)

  const banks = [...shore, ...shore.map(p => new T.Vector2(p.x - 175, p.y - 218)).reverse()]
  const water = new T.ShapeGeometry(new T.Shape(banks)).rotateX(pi / 2)
  const river = new T.Mesh(water, waterSurface(
    new T.MeshLambertMaterial({color:0x5dacc2,side:T.DoubleSide}),{river:true,sky:scene.background},
  ))
  river.position.y = 0.25
  scene.add(river)

  const city = []
  function block(x, z, w, h, d, heading, paint, roof = 0xebefe9) {
    city.push([x, h / 2 - 0.4, z, w, h, d, heading, paint])
    city.push([x, h, z, w * 1.01, 1.3, d * 1.01, heading, roof])
    city.push([x, h + 1.6, z, w * 0.3, 2.6, d * 0.44, heading, 0xd9e3e1])
  }
  // Nanbu pier and the small plaza at the north end of its approach.
  city.push([490, 1.5, 212, 66, 3, 13, 0.54, 0xc9b89c])
  city.push([500, 1, 230, 21, 2, 31, 0.54, 0xdacdb3])
  for (let i = -4; i <= 4; i++) {
    city.push([486 + i * 6.5, 3.6, 207 - i * 3.9, 0.9, 2.1, 0.9, 0.54, 0x365254])
  }
  // Compact, irregular urban blocks east of the dormitories.
  const roofs = [0xab7664, 0xc29478, 0xd1cac1, 0xb8af9d, 0xb1bdbe, 0x7e9daa]
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 18; j++) {
      const x = 920 + i * 21 + j * 3
      const z = 1132 + j * 21
      if (x > 1230 + j * 4.7 || x < 927 + j * 2 || random() < 0.13) continue
      const h = 8 + random() * 14
      const angle = (j < 10 ? 0.49 : -0.28) + random() * 0.18
      block(x, z, 12 + random() * 5, h, 15, angle, 0xd1c4b8, roofs[Math.floor(random() * roofs.length)])
      for (let y = 4; y < h - 1; y += 4.5) {
        city.push([x, y, z, 10, 1.8, 15.2, angle, 0x7b8b91])
      }
    }
  }
  block(957, 1362, 38, 21, 160, 0.1, 0xd8c4aa, 0xc2c7c6)
  block(1051, 1490, 165, 19, 43, 0.1, 0xc89e85, 0xabbabe)
  instances(scene, new T.BoxGeometry(), new T.MeshLambertMaterial(), city)
  city.length = 0
  for (let i = 0; i < 580; i++) {
    const x = random() * 5000 - 1800, z = random() * 4800 - 1500
    if (x > -300 && x < 1820 && z > -950 && z < 2230) continue
    if (Math.abs(z - riverEdge(x) + 310) < 430) continue
    block(x, z, 32 + random() * 49, 15 + random() ** 2 * 100, 31 + random() * 14,
      Math.round(x / 440) * 0.4, [0xc1cfce, 0xb3c1bf, 0xe0e6de, 0xc5d5d6][i % 4])
  }
  const skyline = instances(scene, new T.BoxGeometry(), new T.MeshLambertMaterial(), city, false)
  skyline.userData.skipCampusReflection = true
}

export function landscape(scene, plan, isGrass, compact) {
  surroundings(scene)
  const width = plan.naturalWidth, height = plan.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(plan, 0, 0)
  const pixels = ctx.getImageData(0, 0, width, height).data

  const trunks = [], foliage = [], far = [], shade = []
  const tones = [0x468454, 0x59964e, 0x8bb545, 0x479555, 0x619845, 0x397c50,
    0x7ea947, 0x527f38, 0x729e45, 0x2f7b51, 0x8bbd55, 0x63a756]
  const forest = new T.Color(0x41633d)
  const green = () => tones[Math.floor(random() * tones.length)]
  function plantingBed(x,z) {
    if (onTrail(x,z)) return false
    if (z > 700 && z < 870 && Math.abs(Math.abs(x-940)-62) < 8) return false
    if (x >= 873 && x <= 934 && z >= 1505 && z <= 1577) return false
    const u = (x - 822) * .918 - (z - 1143) * .397
    const v = (x - 822) * .397 + (z - 1143) * .918
    if (Math.abs(u) < 8 && Math.abs(v) < 47 ||
        Math.abs(v) > 31 && Math.abs(v) < 56 && u*Math.sign(v) > -50 && u*Math.sign(v) < 10 ||
        Math.abs(u + 52) < 12 && v > 17 && v < 53 ||
        u > 29 && u < 113 && v < -15 && v > -48 ||
        x > 877 && x < 914 && z > 1050 && z < 1112 ||
        x > 785 && x < 800 && z > 1197 && z < 1255) return false
    if (tunnelClearance(x, z) || (x > 788 && x < 850 && z > 490 && z < 588)) return false
    return true
  }
  function plant(x, z, r, h, tint, detail = true) {
    if (!plantingBed(x,z)) return
    const y = h * (detail ? 0.6 : 0.37)
    const ground = groundHeight(x,z)
    const angle = random() * pi * 2
    const leaves = detail ? foliage : far
    leaves.push([x, ground + y, z, r * 1.3, h * (0.4 + 0.05*Math.cos(angle)), r * 1.24, angle, color.set(tint).lerp(forest, 0.52).getHex()])
    if (detail) trunks.push([x, ground + y / 2 - .15, z, r * 0.072, y+.3, r * 0.072, angle])
    if (!ground) shade.push([x, 0.24, z, r * 3.9, 1, r * 3.9, angle])
  }

  // Align the formal rows with the axis of the library and gate.
  for (const x of [878, 887, 906, 915, 964, 973, 993, 1002]) {
    for (let z = 404; z < 680; z += 8) {
      if (z > 449 && z < 464) continue
      if (Math.abs(z - 541) < 8 || Math.abs(z - 633) < 6 || Math.abs(z - 499) < 5) continue
      const inner = x === 915 || x === 964
      plant(x, z, inner ? 3.6 : 4.2, inner ? 13.7 : 11 + random() * 3,
        inner ? (random() < 0.7 ? 0x9cb64b : 0xbac051) : green())
    }
  }
  for (const x of [895, 917, 961, 984]) {
    for (let z = 177; z < 382; z += 8) {
      if (z < 211 && x < 945 || z > 277 && z < 298 || z < 270 && (x === 917 || x === 961)) continue
      if (z > 298 && z < 375 && (x === 895 || x === 984)) continue
      plant(x, z, 3.85, 10 + random() * 2, green())
    }
  }

  // East side of the lecture halls, seen from the south at 03:41 in the 2021 flight.
  // Keep the space by the first wing open and follow the diagonal roadside.
  const roadside = [0x387c49, 0x3a7046, 0x5e9247, 0x35714b, 0x4e874b]
  for (let z = 464; z <= 679; z += 6) {
    const x = 1209 - (z - 443) * 0.305 + random() * 1.4
    if ([503, 554, 602, 652].some(entry => Math.abs(z - entry) < 3.5)) continue
    const shade = roadside[Math.floor(random() * roadside.length)]
    plant(x, z, 5.2 + random() * 1.2, 13 + random() * 5, shade)
    if (z >= 493) plant(x - 9, z, 2.8 + random() * 2, 8 + random() * 3, green())
  }
  for (let z = 494; z < 675; z += 3) {
    const x = 1207 - (z - 443) * 0.305
    if (isGrass(x, z)) plant(x, z, 1.9, 2.1, 0x508744)
  }
  for (const [x0, z0, x1, z1, n] of [
    [1137, 449, 1200, 449, 9], [1133, 461, 1133, 485, 4],
    [630, 1672, 713, 1615, 15], [768, 1592, 865, 1559, 13],
    [1078, 1572, 1104, 1856, 32],
  ]) {
    for (let i = 0; i <= n; i++) {
      const x = T.MathUtils.lerp(x0, x1, i/n)
      const z = T.MathUtils.lerp(z0, z1, i/n)
      if (isGrass(x, z)) plant(x, z, 4.1, 11 + random() * 3, green())
    }
  }
  const dormLawn = new Path2D('M605 1657 L686 1579 L719 1607 L619 1678 Z')
  for (const [x,z] of [[1131,795],[1146,798],[1164,781],[1175,785]]) {
    plant(x,z,2.7,7.5,green())
  }
  for (let z=700;z<850;z+=7) {
    for (let x=1018;x<1167-(z-570)*.36;x+=7) {
      const tx=x+random()*4, tz=z+random()*4
      if (isGrass(tx,tz)) plant(tx,tz,3+random()*2.5,6+random()*6,green())
    }
  }
  // Classify the green ink of the supplied master plan, then check against
  // the model's road and water masks to keep trees off the paved areas.
  for (let iz = 0; iz < height; iz += 6.3) {
    for (let ix = 0; ix < width; ix += 6.3) {
      const x = ix + random() * 5, z = iz + random() * 5
      if (z>696 && z<852 && x>1017 && x<1167-(z-570)*.36) continue
      if (x > 868 && x < 1010 && z > 390 && z < 737 || x > 891 && x < 987 && z < 386) continue
      if (x > 530 && x < 646 && z > 1025 && z < 1239) continue
      if (x > 1084 && x < 1222 && z > 819 && z < 1043) continue
      if (z > 445 && z < 682 && x > 1263 - z * 0.25 && x < 1360 - z * 0.30) continue
      if (z > 1570 && x < 730 && ctx.isPointInPath(dormLawn, x, z)) continue
      const p = (Math.floor(z) * width + Math.floor(x)) * 4
      const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2]
      if (g - r < 34 || g - b < 16 || !isGrass(x, z)) continue
      const dark = g < 176
      if (!dark && random() > 0.39) continue
      const size = (dark ? 3.7 : 2.7) + random() * 2.9
      const tint = random() < 0.022 ? (random() > 0.45 ? 0xe9a079 : 0xf2bdc5) : green()
      plant(x, z, size, size * (1.7 + random() * 1.55), tint)
    }
  }
  const boundary = new Path2D('M52 1131 L286 665 L466 466 L975 123 L1260 80 L1520 164 L1270 637 L1235 1066 L861 1141 L912 1510 L1081 1530 L1109 1880 L794 1960 Z')
  for (let i = 0; i < 18200; i++) {
    const x = random() * 2950 - 680
    const z = random() * 3180 - 590
    const edge = z - riverEdge(x)
    if (edge < 15 && edge > -510 || !isGrass(x, z) || ctx.isPointInPath(boundary, x, z)) continue
    if (x > 0 && x < width && z > 0 && z < height) {
      const p = (Math.floor(z) * width + Math.floor(x)) * 4
      if (pixels[p] < 164 || Math.abs(pixels[p] - pixels[p + 1]) > 6) continue
      if (x > 902 && x < 1325 && z > 1110 && z < 1520) continue
    }
    const radius = 6 + random() * 8
    plant(x, z, radius, radius * 1.38, green(), false)
  }
  for (let x = 80; x < 1580; x += 10) {
    const bank = riverEdge(x)
    for (let j = 0; j < 11; j++) {
      const z = bank + 12 + j * 11 + random() * 5
      if (Math.abs(x - 490 - (z - 212) * 0.55) < 20) continue
      if (isGrass(x, z) && !ctx.isPointInPath(boundary, x, z)) {
        plant(x, z, 5 + random() * 4, 12 + random() * 9, green())
      }
    }
  }
  // One tile, not the whole campus, is the unit of frustum culling.
  const bark = new T.MeshLambertMaterial({color:0x74624d})
  const trunk = new T.CylinderGeometry(.6,1,1,5,1,true)
  for (const tile of groupVegetation(trunks,480)) instances(scene,trunk,bark,tile.items)
  const grounds = new T.PlaneGeometry().rotateX(-pi/2)
  const contact = contactShade()
  for (const tile of groupVegetation(shade,640)) instances(scene,grounds,contact,tile.items,false)

  const tree = canopy(true)
  const leaves = createLeafCanopies()
  const detailTiles = []
  for (const tile of groupVegetation(foliage,160)) {
    // A dominant crown type per tile avoids tripling the batches. Per-tree
    // orientation, volume and species tint still come from the existing map.
    const ix=Math.floor(tile.x/160), iz=Math.floor(tile.z/160)
    const species=leaves.variants[Math.abs(ix*17+iz*29)%leaves.variants.length]
    const distant = instances(scene,leaves.distance,leaves.material,tile.items,false)
    const middle = instances(scene,species.medium,leaves.material,tile.items)
    const finer = compact ? null : instances(scene,species.near,leaves.material,tile.items)
    middle.visible = false
    if (finer) finer.visible = false
    detailTiles.push({distant,middle,finer,x:tile.x,z:tile.z})
  }
  // Keep the surrounding city skyline cheap; only nearby campus trees
  // switch to the finer mesh. Position and plant placement never change.
  for (const tile of groupVegetation(far,480)) {
    const backdrop=instances(scene,tree.geometry,tree.material,tile.items,false)
    backdrop.userData.skipCampusReflection=true
  }

  const undergrowth = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const grow = installGroundcover(scene,trunks,groundHeight,(x,z)=>{
    if(x<1 || x>=width || z<1 || z>=height || !plantingBed(x,z) || !isGrass(x,z)) return false
    const offset=(Math.floor(z)*width+Math.floor(x))*4
    return pixels[offset+1]-pixels[offset]>16 && pixels[offset+1]-pixels[offset+2]>13
  },undergrowth,instances,compact)

  return function detailAt(camera, roaming, lowQuality) {
    grow(camera,roaming,lowQuality)
    for (const tile of detailTiles) {
      const distance = Math.hypot(
        Math.max(0,Math.abs(camera.position.x-tile.x)-80),
        roaming ? 0 : camera.position.y*.75,
        Math.max(0,Math.abs(camera.position.z-tile.z)-80),
      )
      const fineRange = (roaming ? 28 : 42) + (tile.finer?.visible ? 24 : 0)
      const middleRange = (lowQuality ? 50 : compact ? 105 : 151) + (tile.middle.visible ? 26 : 0)
      const useFine = !!tile.finer && !lowQuality && distance < fineRange
      const useMiddle = !useFine && distance < middleRange
      tile.distant.visible = !(useFine || useMiddle)
      tile.middle.visible = useMiddle
      if (tile.finer) tile.finer.visible = useFine
    }
  }
}
