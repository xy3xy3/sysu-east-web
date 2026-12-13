import * as T from 'three'

const cream = 0xefe6d4, stone = 0xb5aba3, brick = 0xac5543, lightBrick = 0xc46750
const steel = 0x526167, red = 0xcf3d34, yellow = 0xf2bb53, paint = 0xf1f2e8
const green = 0x396953, tile = 0x55855e

// 2021 footage at 01:19 shows the two entrances across the road from one
// another. Positive local x runs along the road to the northeast.
export function buildTunnelGates(scene, box, face) {
  function gate(x, z, academic) {
    const angle = 0.775
    const c = Math.cos(angle), s = Math.sin(angle)
    const front = academic ? 1 : -1
    const at = (u, v, y) => [x + c * u + s * v, y, z - s * u + c * v]
    function block(u, v, y, width, depth, height, color, turn = 0) {
      box({angle, at: () => at(u, v, y)}, 0, y, width, height, depth, color, turn)
    }
    function column(u, height) {
      block(u, 0, height / 2, 1.34, 1.65, height, brick)
      block(u, 0, 0.34, 1.55, 1.92, 0.68, stone)
      block(u, 0, 0.74, 1.6, 1.97, 0.13, cream)
      for (const offset of [-0.54, 0.54]) {
        block(u + offset, 0, height / 2 + 0.28, 0.1, 1.73, height - 1.02, lightBrick)
      }
      block(u, 0, height - 0.35, 1.55, 1.9, 0.17, 0x834132)
      block(u, 0, height - 0.16, 1.69, 1.97, 0.21, cream)
    }
    function glazedRoof(u, y, width, depth) {
      const rise = depth * 0.32
      block(u, 0, y - 0.4, width - 2.6, 2.7, 0.82, brick)
      block(u, 0, y - 0.04, width - 1.6, depth - 0.7, 0.21, 0x733828)
      // Sweep narrow rows of tiles from the ridge to the upturned eave.
      const n = Math.ceil(width / 0.23)
      function roofPoint(i, t, side, dy = 0) {
        const q = 2 * i / n - 1
        const bend = Math.abs(q) ** 8
        return at(u + q * (width / 2 - (1 - t) * 1.25), side * t * depth / 2,
          y + rise * (1 - t) ** 1.65 + (0.18 + 0.27 * t) * bend + dy)
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 5; j++) {
            const t = j / 5, k = (j + 1) / 5
            face(roofPoint(i, t, side), roofPoint(i + 1, t, side),
              roofPoint(i + 1, k, side), roofPoint(i, k, side), i % 2 ? green : tile)
          }
          face(roofPoint(i, 1, side), roofPoint(i + 1, 1, side),
            roofPoint(i + 1, 1, side, -0.19), roofPoint(i, 1, side, -0.19), cream)
        }
        for (const i of [0,n]) {
          for (let j = 0; j < 5; j++) {
            const t = j / 5, k = (j + 1) / 5
            const a = roofPoint(i, t, side), b = roofPoint(i, k, side)
            face(a, b, [b[0], y - 0.08, b[2]], [a[0], y - 0.08, a[2]], green)
          }
        }
      }
      block(u, 0, y + rise + 0.1, width - 2.23, 0.28, 0.27, 0x284f41)
      for (const sign of [-1, 1]) {
        block(u + sign * (width / 2 - 1.12), 0, y + rise + 0.23, 0.21, 0.3, 0.45, green)
      }
    }
    function flatRoof(u, h, w) {
      block(u, 0, h - 0.27, w, 4.2, 0.5, brick)
      block(u, 0, h, w - 0.35, 3.81, 0.11, stone)
      for (const side of [-1, 1]) {
        block(u, side * 1.96, h + 0.12, w, 0.31, 0.31, cream)
        block(u + side * (w / 2 - 0.18), 0, h + 0.12, 0.37, 3.75, 0.31, cream)
      }
      for (let i = 1; i < 4; i++) block(u + w * (i/4 - 0.5), 0, h + 0.07, 0.18, 3.76, 0.21, 0xd8d3c9)
    }

    function fence(from, to, v = 0) {
      const count = Math.ceil((to - from) / 4)
      const step = (to - from) / count
      block((to + from) / 2, v, 0.21, to - from, 0.46, 0.42, stone)
      block((to + from) / 2, v, 1.88, to - from, 0.14, 0.12, steel)
      for (let i = 0; i <= count; i++) {
        const a = from + step * i
        block(a, v, 1.11, 0.48, 0.59, 2.22, brick)
        block(a, v, 2.24, 0.63, 0.74, 0.14, cream)
        if (i === count) break
        for (let j = 1; j < 10; j++) block(a + step * j / 10, v, 1.18, 0.077, 0.09, 1.66, steel)
        block(a + step / 2, v - 1.2 * front, 0.56, step - 0.12, 1.52, 1.12, 0x50783f)
        block(a + step / 2, v - 1.2 * front, 1.15, step - 0.25, 1.45, 0.3, i % 2 ? 0x709844 : 0x80a052)
      }
    }

    // Paved aprons, zebra crossings and crosshatched no-parking areas.
    block(0, 0, 0.034, 27, 10.7, 0.05, 0x858b8c)
    block(0, 8.9 * front, 0.041, 30, 9.5, 0.067, 0x93918a)
    for (let i = -10; i <= 10; i++) block(i * 1.21, 4.45 * front, 0.091, 0.54, 3.4, 0.022, paint)
    for (let i = -4; i <= 4; i++) {
      for (const dir of [-1, 1]) block(i * 2.72, 9.67 * front, 0.094, 0.13, 9.55, 0.019, 0xf8df9c, dir * 0.78)
    }
    for (const side of [-1,1]) {
      const col = side * 4.14
      block(col, 0, 0.25, 0.81, 6.18, 0.4, yellow)
      block(col, 0, 1.01, 0.58, 0.91, 1.47, yellow)
      block(col, 0, 1.54, 0.6, 0.94, 0.29, steel)
      for (let j = 0; j < 10; j++) block(col - side * (0.45 + j * 0.37), 0, 1.1, 0.37, 0.12, 0.14, j % 2 ? red : paint)
      const d = -front * 8.6
      block(side * 2.1, d, 0.09, 0.25, 3.25, 0.025, paint)
      for (const a of [-1,1]) block(side * 2.1 + a * 0.29, d + side * 1.2, 0.092, 0.27, 1.25, 0.024, paint, -a * side * 0.54)
      const lateral = 13.65 * side
      block(lateral, 3.15 * front, 4.62, 0.16, 0.16, 9.24, 0xc8cccc)
      block(lateral - side, 3.15 * front, 9.12, 2.15, 0.19, 0.14, cream)
      block(lateral - side * 2.08, 3.15 * front, 9.09, 1.02, 0.56, 0.25, 0xe4e2da)
    }
    for (let i = -4; i < 5; i++) {
      block(0, i * 0.82, 0.53, 0.16, 0.16, 0.93, red)
      block(0, i * 0.82, 0.85, 0.18, 0.18, 0.1, cream)
    }
    block(0, 0, 1.035, 0.12, 6.9, 0.09, red)
    const high = academic ? 6.35 : 6.1
    for (const side of [-1, 1]) column(5.1 * side, high)
    if (academic) {
      for (const side of [-1, 1]) {
        column(12.12 * side, 4.24)
        glazedRoof(side * 8.92, 4.36, 9.44, 3.8)
      }
      glazedRoof(0, 6.38, 14.18, 5.15)
      fence(-30, -12.9)
      fence(12.9, 23)
    } else {
      column(-12.1, 4.3)
      flatRoof(-8.8, 4.53, 8.6)
      flatRoof(1.38, 6.4, 15.9)
      for (let i = 0; i < 11; i++) {
        block(6.1 + i * 0.81, -i * 0.26, 1.29, 0.9, 0.72, 2.58, brick, 0.31)
        block(6.1 + i * 0.81, -i * 0.26, 2.63, 0.91, 0.85, 0.15, green, 0.31)
      }
      fence(-26, -12.9)
      fence(14.7, 40, -3.4)
    }
    // Small covered pedestrian station on the west side of the entrance.
    block(-8.65, 0, 1.34, 2.88, 2.68, 2.61, 0x687f86)
    block(-8.65, 0, 0.59, 2.95, 2.74, 1.12, 0xdad0b8)
    block(-8.65, 0, 2.74, 3.32, 3.07, 0.26, cream)
    for (const u of [-9.96,-8.65,-7.34]) block(u, 0, 1.87, 0.12, 2.78, 1.45, 0xd2dfdd)
    // The footage resolves the signs' positions, but not their lettering.
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 96
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#843b2c'
      ctx.fillRect(0, 0, 512, 96)
      ctx.font = 'bold 78px serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fbe5b2'
      ctx.fillText(academic ? '教 学 区' : '生 活 区', 256, 76)
      const map = new T.CanvasTexture(canvas)
      map.colorSpace = T.SRGBColorSpace
      const sign = new T.Mesh(new T.PlaneGeometry(4.5, 0.85),new T.MeshBasicMaterial({map}))
      sign.position.set(...at(0, (academic ? 1.41 : 2.12) * front, academic ? 5.92 : 6.03))
      sign.rotation.y = angle + (academic ? 0 : Math.PI)
      scene.add(sign)
    }
  }
  gate(495,1349,true)
  gate(537,1392,false)

  const trees = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial(), 15)
  for (let i = 0; i < trees.count; i++) {
    const t = 0.27 + (i - 7) * 0.0108
    const x = 361 + 628*t - 172*t*t, z = 1519 - 634*t + 259*t*t
    const radius = 2.24 + (i % 4) * 0.14
    const p = { angle: 0, at: (_, y) => [x, y, z] }
    box(p, 0, 2.2, 0.24, 4.4, 0.24, 0x82654c)
    box(p, 0, 0.7, 0.26, 1.4, 0.26, cream)
    const m = new T.Matrix4().makeScale(radius * 1.12, 1.85, radius)
    m.setPosition(x, 5.18 + 0.15 * (i % 3), z)
    trees.setMatrixAt(i, m)
    trees.setColorAt(i, new T.Color([0x689951, 0x82af52, 0x477e4d][i % 3]))
  }
  trees.castShadow = trees.receiveShadow = true
  scene.add(trees)
}
