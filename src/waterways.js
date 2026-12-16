import * as T from 'three'
import { buildTunnel } from './tunnel.js'
import { libraryTerrain } from './library-grade.js'
import { waterSurface } from './daylight.js'
import { campusReflection, trackWater } from './water-reflection.js'

const waterHeight = -2.8

// Use the same curves as the cartography to cut the ground and line the canal.
// An SVG path measures the Beziers at even intervals, including on long bends.
function contour(d) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const length = path.getTotalLength()
  const count = Math.ceil(length / 2)
  return Array.from({length: count}, (_, i) => {
    const p = path.getPointAtLength(i * length / count)
    return new T.Vector2(p.x, -p.y)
  })
}

function surfaceMap(canvas) {
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function plane(scene, shape, map, y, reflection = null) {
  const geometry = new T.ShapeGeometry(shape)
  const {position, uv} = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 1564, 1 + position.getY(i) / 1989)
  }
  geometry.rotateX(-Math.PI / 2)
  const material = new T.MeshLambertMaterial({map})
  const surface = new T.Mesh(geometry, reflection ? waterSurface(material, { reflection, sky:scene.background }) : material)
  surface.position.y = y
  surface.receiveShadow = true
  scene.add(surface)
  return surface
}

function wall(scene, points) {
  const geometry = new T.BufferGeometry()
  const positions = [], colors = [], indices = []
  const layers = [[0.04,0xccbea2], [-0.32,0xd6c8ae], [-0.4,0x998773],
    [-1.9,0x938472], [-2.15,0x66705b], [-3,0x41584e]]
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    layers.forEach(([y, tint], level) => {
      positions.push(p.x, y, -p.y)
      colors.push(...new T.Color(tint).toArray())
      if (level === 0) return
      const a = i * layers.length + level
      const b = ((i + 1) % points.length) * layers.length + level
      indices.push(a-1, a, b, a-1, b, b-1)
    })
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const bank = new T.Mesh(geometry, new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}))
  bank.castShadow = bank.receiveShadow = true
  scene.add(bank)
}

export function terrain(scene, canvas, {paths, waterMap}) {
  const land = new T.Shape([
    new T.Vector2(0, 0), new T.Vector2(1564, 0),
    new T.Vector2(1564, -1989), new T.Vector2(0, -1989),
  ])
  // Blend the bank's green-brown into the painted water map once, without adding
  // an overlay mesh or another texture lookup during rendering.
  const bankTone = new Path2D(paths.join(' '))
  bankTone.moveTo(809.8, 624)
  bankTone.arc(798, 624, 11.8, 0, 2 * Math.PI)
  const ink = waterMap.getContext('2d')
  ink.save()
  ink.strokeStyle = 'rgba(42, 56, 43, .55)'
  ink.lineWidth = 8
  ink.filter = 'blur(2.1px)'
  ink.stroke(bankTone)
  ink.restore()
  const landTexture = surfaceMap(canvas), waterTexture = surfaceMap(waterMap)
  const reflection = campusReflection(scene, waterHeight)
  const island = new T.Shape()
  island.absarc(798, -624, 11.8, 0, 2 * Math.PI)
  paths.forEach((path, i) => {
    const edge = contour(path)
    land.holes.push(new T.Path(edge))
    const basin = new T.Shape(edge)
    if (i === 0) basin.holes.push(island)
    const surface = plane(scene, basin, waterTexture, waterHeight, reflection)
    surface.name = i === 0 ? 'Campus lake and western canal' : 'Northern canal'
    trackWater(reflection, surface)
    wall(scene, edge)
  })
  plane(scene, island, landTexture, 0).name = 'Campus lake island'
  wall(scene, island.getPoints(24).slice(0, -1))
  buildTunnel(scene, land)
  const slopes = libraryTerrain(land, 1564, 1989)
  const ground = plane(scene, land, landTexture, 0)
  ground.name = 'Campus grounds'
  const patch = new T.Mesh(slopes, ground.material)
  patch.name = 'Library approach and eastern hill'
  patch.receiveShadow = true
  scene.add(patch)
}
