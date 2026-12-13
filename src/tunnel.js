import * as T from 'three'
import { buildTunnelGates } from './tunnel-gates.js'

// The 2021 aerial, 01:08..01:25, follows this underpass from south to north.
// Stations run in the opposite direction, from the track to the dormitories.
const north = [[511,1145], [511,1212], [511,1266], [512,1290], [516,1305], [523,1314]]
const south = [[569,1370], [576,1379], [583,1397], [600,1431], [620,1459], [659,1506], [699,1556]]
const depth = 5.8
const width = 9.6 // measured from the centreline to each retaining wall
const stations = [...north, ...south]

export function tunnelClearance(x, z) {
  if (z > 1040 && z < 1110 && x > 475 && x < 521) return true
  if (z >= 1060 && z <= 1340 && Math.abs(x - (476 + (1334 - z) * 0.024)) < 9) return true
  if (x < 480 || x > 723 || z < 1125 || z > 1575) return false
  for (let i = 1; i < stations.length; i++) {
    const [a,b] = stations[i - 1]
    const dx = stations[i][0] - a, dz = stations[i][1] - b
    const t = T.MathUtils.clamp(((x-a)*dx + (z-b)*dz) / (dx*dx + dz*dz), 0, 1)
    if (Math.hypot(x-a-dx*t, z-b-dz*t) < 15) return true
  }
  return x > 480 && x < 579 && Math.abs(z - x - 845) < 24
}

function alignment(points, grade) {
  const curve = new T.SplineCurve(points.map(p => new T.Vector2(...p)))
  const count = Math.ceil(curve.getLength() / 1.75)
  return Array.from({length: count + 1}, (_, i) => {
    const t = i / count
    const p = curve.getPointAt(t)
    const dir = curve.getTangentAt(t)
    return {
      y: grade(t),
      angle: Math.atan2(dir.x, dir.y),
      at: (offset, y) => [p.x + dir.y * offset, y, p.y - dir.x * offset],
    }
  })
}

const stepsWidth = 4.3
function excavate(land, path, first, last) {
  const edge = (r, lateral) => {
    const [x, , z] = r.at(lateral, 0)
    return new T.Vector2(x, -z)
  }
  land.holes.push(new T.Path([
    ...path.slice(0, first + 1).map(r => edge(r, -width)),
    ...path.slice(first, last + 1).map(r => edge(r, -width - stepsWidth)),
    ...path.slice(last).map(r => edge(r, -width)),
    ...path.map(r => edge(r, width)).reverse(),
  ]))
}

// The open cuts stop at the two headwalls. The centre section stays covered
// by the original terrain, keeping the ring road and median continuous.
export function buildTunnel(scene, land) {
  const positions = [], colors = [], blocks = []
  const ivory = 0xe9e4d8, brick = 0xad6251, peach = 0xc48e78, rail = 0x77837f
  const tint = new T.Color()
  function face(a, b, c, d, shade) {
    positions.push(...a, ...b, ...d, ...b, ...c, ...d)
    tint.setHex(shade)
    for (let i = 0; i < 6; i++) colors.push(tint.r, tint.g, tint.b)
  }
  function box(p, lateral, y, w, h, d, color, turn = 0) {
    const matrix = new T.Matrix4().makeRotationY(p.angle + turn)
    matrix.setPosition(...p.at(lateral, y))
    matrix.scale(new T.Vector3(w, h, d))
    blocks.push({ matrix, color })
  }
  function road(a, b, covered) {
    const band = (left, right, dy, color) => face(
      a.at(left, a.y + dy), b.at(left, b.y + dy),
      b.at(right, b.y + dy), a.at(right, a.y + dy), color)
    const edge = (x, low, high, color) => face(
      a.at(x, a.y + low), a.at(x, a.y + high),
      b.at(x, b.y + high), b.at(x, b.y + low), color)
    band(-6.3, 6.3, 0, covered ? 0x4e555b : 0x83898d)
    for (const side of [-1, 1]) {
      band(6.3 * side, width * side, 0.16, covered ? 0x926e60 : peach)
      edge(6.3 * side, 0, 0.17, ivory)
      band(6.29 * side, 6.6 * side, 0.17, ivory)
      band(5.95 * side, 6.07 * side, 0.024, ivory)
      band(0.3 * side, 0.45 * side, 0.022, 0xffd56d)
    }
    if (covered) {
      for (const x of [-width, width, -0.22, 0.22]) edge(x, 0, depth - 0.56, 0x898982)
      band(-width, width, depth - 0.56, 0x646866)
    } else {
      edge(0, 0, 0.68, 0x4d5656)
      band(-0.09, 0.09, 0.7, rail)
    }
  }
  function retaining(a, b, x) {
    face(a.at(x, a.y), b.at(x, b.y), b.at(x, 0.64), a.at(x, 0.64), brick)
    face(a.at(x, 0.65), b.at(x, 0.65), b.at(x, 0.87), a.at(x, 0.87), ivory)
    face(a.at(x - 0.3, 0.87), b.at(x - 0.3, 0.87),
      b.at(x + 0.3, 0.87), a.at(x + 0.3, 0.87), ivory)
    const base = x - Math.sign(x) * 0.03
    face(a.at(base, a.y + 0.16), b.at(base, b.y + 0.16),
      b.at(base, b.y + 0.42), a.at(base, a.y + 0.42), 0x875f50)
  }
  function staircase(stations) {
    const a = stations[0]
    // Two flights, with an intermediate landing and a level lower exit.
    const height = -a.y - 0.16
    const count = 2 * Math.ceil(height / 0.36)
    const landing = 0.115
    const tread = (1 - 2 * landing) / count
    function point(t, lateral, y) {
      const u = t * (stations.length - 1)
      const i = Math.min(stations.length - 2, Math.floor(u))
      const p = stations[i].at(lateral, y)
      const q = stations[i + 1].at(lateral, y)
      return p.map((v, j) => T.MathUtils.lerp(v, q[j], u - i))
    }
    function step(start, size, y) {
      const left = -width - stepsWidth - 0.035, right = -width + 0.035
      const p = point(start, left, y), q = point(start, right, y)
      face(p, q, point(start + size, right, y), point(start + size, left, y), 0xe0cdb9)
      face(p, q, point(start, right, y - 0.21), point(start, left, y - 0.21), 0xaa8d79)
    }
    step(0, landing, -height)
    step(0.5, landing, -height / 2)
    for (let i = 0; i < count; i++) {
      step(landing + i * tread + (i >= count / 2 ? landing : 0), tread, -height * (1 - (i + 1) / count))
    }
    face(a.at(-width, a.y), a.at(-width - stepsWidth, a.y),
      a.at(-width - stepsWidth, 0.6), a.at(-width, 0.6), brick)
  }
  function ramp(path, northSide) {
    const first = northSide ? path.length - 33 : 16
    const last = first + 11
    excavate(land, path, first, last)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      road(a, b, false)
      retaining(a, b, width)
      if (i > first && i <= last) {
        retaining(a, b, -width - stepsWidth)
        if (northSide ? i < last : i > first + 1) retaining(a, b, -width)
      } else retaining(a, b, -width)
      if (i % 14 === 4) {
        const side = i % 28 === 4 ? 1 : -1
        box(a, side * 9.1, a.y + 3.9, 0.18, 7.8, 0.18, rail)
        box(a, side * 8.1, a.y + 7.78, 2.2, 0.17, 0.24, rail)
        box(a, side * 6.9, a.y + 7.76, 1.4, 0.26, 0.57, ivory)
      }
      if (i % 21 === 7) {
        for (const dir of [-1, 1]) {
          for (const dz of [-0.85, 0, 0.85]) {
            const [x, y, z] = a.at(3.26 * dir, a.y + 0.065 + (b.y - a.y) * dz / 1.75)
            const p = { angle: a.angle, at: () => [x + dz * Math.sin(a.angle), y, z + dz * Math.cos(a.angle)] }
            box(p, 0, y, 5.15, 0.067, 0.24, 0xffe4a4)
          }
        }
      }
    }
    const steps = path.slice(first, last + 1)
    staircase(northSide ? steps.reverse() : steps)
  }

  const down = alignment(north, t => -depth * T.MathUtils.smoothstep(t, 0, 0.9))
  const up = alignment(south, t => -depth * (1 - T.MathUtils.smoothstep(t, 0.05, 1)))
  ramp(down, true)
  ramp(up, false)
  const tunnel = alignment([north.at(-1), south[0]], () => -depth)
  tunnel[0] = down.at(-1)
  tunnel[tunnel.length - 1] = up[0]
  for (let i = 1; i < tunnel.length; i++) {
    road(tunnel[i - 1], tunnel[i], true)
    if (i % 5 === 3) {
      for (const side of [-1, 1]) {
        box(tunnel[i], side * 4.5, -0.64, 0.5, 0.14, 2.5, 0xfff4be)
      }
    }
  }
  for (const p of [tunnel[0], tunnel.at(-1)]) {
    box(p, 0, -0.09, width * 2 + 1.7, 1.56, 0.95, 0xddd9ce)
    box(p, 0, 0.73, width * 2 + 2, 0.22, 1.12, ivory)
    for (const x of [0, -width, width]) {
      box(p, x, -3.16, 0.76, 5.28, 1.05, ivory)
      for (const side of [-1, 1]) box(p, x + side * 0.5, -0.86, 0.83, 0.65, 0.91, 0xd6d0c4, 0)
      for (let i = 0; i < 6; i++) box(p, x, -5.48 + i * 0.22, 0.8, 0.22, 1.1, i % 2 ? 0x353933 : 0xffcd52)
    }
  }

  // Local traffic uses the two gates beside the ramps, independent of the
  // sunken route. The south service road crosses over the portal itself.
  function driveway(points, halfWidth, libraryRoad = false) {
    const path = alignment(points, () => 0)
    const level = libraryRoad ? 0.063 : 0.032
    for (let i = 1; i < path.length; i++) {
      const a = path[i-1], b = path[i]
      face(a.at(-halfWidth,level), b.at(-halfWidth,level),
        b.at(halfWidth,level), a.at(halfWidth,level), 0x868d92)
      for (const sign of [-1, 1]) {
        const x = sign * halfWidth
        if (!libraryRoad || i < 32 || i > 45) {
          face(a.at(x,level), b.at(x,level), b.at(x+sign,level), a.at(x+sign,level), 0xe0d1bb)
        }
      }
      if (libraryRoad) {
        if ((i < 32 || i > 45) && i % 4 === 1) box(a, 0, 0.09, 0.19, 0.025, 3.2, 0xf4d87e)
        if (i === 31 || i === 46 || i === 194) {
          for (let j = -4; j <= 4; j++) box(a, j * 1.17, 0.1, 0.56, 0.033, 4, ivory)
        }
        if (i > 44 && i < path.length - 12 && i % 19 === 0) {
          box(a, 5.9, 3.72, 0.16, 7.44, 0.16, rail)
          box(a, 4.97, 7.39, 2.06, 0.17, 0.24, rail)
          box(a, 3.92, 7.3, 1.04, 0.22, 0.55, ivory)
        }
      } else if (i % 4 === 2) {
        box(a, 0, 0.056, 0.18, 0.025, 3.1, ivory)
      }
    }
  }
  driveway([[469,1326], [495,1349], [501,1355]], 8.5)
  // At 01:32 the gate faces the bridge. Its cross street turns north beside
  // the underpass and merges with the road to the library past the track.
  driveway([[434,1388], [466,1349], [476,1334], [481,1313], [481,1244],
    [482,1136], [485,1102], [493,1089], [512,1086]], 5.48, true)
  const avenue = []
  for (let z = 1104; z < 1320; z += 11) {
    if (z < 1255 || z > 1300) avenue.push([493,z])
    if ((z > 1260 && z < 1305) || z < 1120) avenue.push([470,z+4])
  }
  const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(1,1), new T.MeshLambertMaterial(), avenue.length)
  avenue.forEach(([x,z], i) => {
    const r = 3.32 + Math.sin(i * 11) * 0.53
    const frame = new T.Matrix4().makeScale(r, 3.62, r)
    frame.setPosition(x, 6.23, z)
    crowns.setMatrixAt(i, frame)
    crowns.setColorAt(i, new T.Color([0x50874b, 0x699646, 0x78aa5a][i % 3]))
    box({angle:0,at:() => [x,2.4,z]}, 0, 2.4, 0.32, 4.8, 0.32, 0x84674f)
  })
  crowns.castShadow = crowns.receiveShadow = true
  scene.add(crowns)
  driveway([[532,1387], [550,1406], [581,1450], [637,1513], [690,1559]], 6.3)
  driveway([[544,1400], [554,1389], [563,1368], [579,1352], [601,1337]], 3.5)
  buildTunnelGates(scene, box, face)

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const pavement = new T.Mesh(geometry, new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide}))
  const fixtures = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), blocks.length)
  blocks.forEach(({matrix, color}, i) => {
    fixtures.setMatrixAt(i, matrix)
    fixtures.setColorAt(i, tint.setHex(color))
  })
  pavement.castShadow = pavement.receiveShadow = true
  fixtures.castShadow = fixtures.receiveShadow = true
  scene.add(pavement, fixtures)
}
