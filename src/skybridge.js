import * as T from 'three'

// Local x follows Zhonghuan Road eastward. Local z crosses the road towards
// Mingde. The two turns are at (807,1109) and (837,1178) in the site plan.
export function buildSkybridge(scene) {
  const site = new T.Group()
  site.name = 'Mingde footbridge'
  site.position.set(822, 0, 1143)
  site.rotation.y = Math.atan2(30, 69)
  const pale = 0xf8f2df, grey = 0xb9bcb4, steel = 0x80979c, dark = 0x3f545e
  const stone = 0xdfdad1, brick = 0xbb7256, green = 0x145949
  const blocks = []
  const box = (x, y, z, w, h, d, color, roll = 0, turn = 0) => {
    const transform = new T.Matrix4().makeRotationY(turn)
    if (roll) transform.multiply(new T.Matrix4().makeRotationZ(roll))
    transform.scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    blocks.push({ transform, color })
  }

  const deck = 7.05
  box(0, deck - .69, 0, 5.9, 1, 81, grey)
  box(0, deck - .13, 0, 6.6, .26, 81, stone)
  for (const z of [-34, -22.5, 0, 22.5, 34]) {
    box(0, 2.92, z, 2.3, 5.84, 1.68, grey)
    box(0, 5.59, z, 5.45, .62, 2, grey)
    box(0, .28, z, 3.4, .56, 2.36, stone)
  }
  for (const side of [-1, 1]) {
    const x = side * 3.14
    box(x, deck + .12, 0, .32, .24, 81, pale)
    box(x, deck - .62, 0, .2, .68, 81, pale)
    for (let j = -25; j <= 25; j++) {
      box(x, deck + .68, j * 1.39, .1, 1.09, .1, steel)
    }
    for (const h of [.45, .77, 1.15]) box(x, deck + h, 0, .12, .1, 70, steel)
    // The planted strips along the parapets end at the turning landings.
    for (let j = -11; j <= 11; j++) {
      box(x, deck + .36, j * 3, .48, .38, 2.94, 0x547b4b)
      box(x, deck + .59, j * 3, .56, .21, 2.94, j % 3 ? 0x769c47 : 0x629046)
    }
  }

  // Both approaches turn 90 degrees. Only the stairs and narrow outer ramps
  // descend. The landings and the main span remain level.
  function approach(side, run) {
    const z = 37.75 * side
    const step = (t, y, dz, w, h, d, color, roll = 0) =>
      box(-side * (3.3 + t), y, z + side * dz, w, h, d, color, -side * roll)
    const slope = Math.atan2(deck - .12, run)
    const length = Math.hypot(run, deck - .12)
    const mid = (deck + .12) / 2
    step(run / 2, mid - .42, 0, length, .57, 5.5, grey, -slope)
    for (let i = 0; i < 44; i++) {
      const top = deck - (deck - .12) * (i + 1) / 44
      step((i + .5) * run / 44, top - .16, 0, run / 44 + .003, .32, 4.5, stone)
    }
    for (const dz of [-2.47, 2.47]) {
      step(run / 2, mid, dz, length, .19, .57, pale, -slope)
      for (const h of [.56, 1.11]) step(run / 2, mid + h, dz, length, .12, .12, steel, -slope)
      for (let i = 0; i <= 18; i++) {
        step(i * run / 18, deck + .55 - (deck - .12) * i / 18, dz, .11, 1.1, .1, steel)
      }
    }
    for (let i = 1; i <= 3; i++) {
      const height = deck * (1 - i / 4) - .47
      step(i * run / 4, height / 2, 0, 1.33, height, 2.1, grey)
    }
    box(0, deck + .67, 40.37 * side, 6.4, 1.12, .15, steel)
    // Tall, dark-clad enclosure at the end of the span.
    box(side * 4.83, 4.96, z, 3.66, 9.92, 4.3, dark)
    box(side * 4.83, 10, z, 3.99, .34, 4.61, steel)
    for (const dz of [-2.16, 2.16]) {
      box(side * 4.83, 4.64, z + dz, 2.91, 8.96, .13, 0x537888)
      for (const i of [-1, 0, 1]) box(side * 4.83 + i, 4.64, z + dz, .08, 8.96, .19, steel)
    }
  }
  approach(-1, 30)
  approach(1, 39)

  // The canopies are visible through the trees in the 985 footage (02:34).
  // The signs and concealed elevations are schematic.
  function gate(side, u, label) {
    const start = blocks.length
    const part = (x, y, z, w, h, d, color) => box(u + side * x, y, side * (42 + z), w, h, d, color)
    part(0, .055, -1, 20.5, .11, 17, 0xe1d5bf)
    for (let i = -4; i <= 4; i++) part(2.25 * i, .115, -1, .08, .01, 17, grey)
    for (const dz of [-7, -4, -1, 2, 5]) part(0, .115, dz, 20.5, .01, .08, grey)
    part(0, 4.25, 0, 15.2, .46, 6.4, dark)
    part(0, 4.56, 0, 15.6, .22, 6.8, pale)
    part(0, 4.7, 0, 14.8, .12, 6.1, steel)
    for (const end of [-1, 1]) {
      for (const dz of [-2, 2]) {
        part(end * 6.55, 2.03, dz, .88, 4.06, 1.1, brick)
        part(end * 6.55, .38, dz, 1, .76, 1.23, grey)
      }
      for (let i = 0; i < 5; i++) {
        part(end * (7.4 + i * 2.8), .92, 0, .42, 1.84, .47, brick)
        part(end * (7.4 + i * 2.8), 1.87, 0, .55, .14, .58, pale)
        if (i < 4) {
          part(end * (8.8 + i * 2.8), .25, 0, 2.8, .5, .28, grey)
          part(end * (8.8 + i * 2.8), 1.54, 0, 2.8, .12, .1, dark)
          for (let j = 1; j < 7; j++) part(end * (7.4 + i * 2.8 + j * .4), 1, 0, .08, 1.1, .08, dark)
        }
      }
    }
    part(-4.5, .69, 0, 2.8, 1.25, 4, brick)
    part(-4.5, 2.21, 0, 2.76, 1.79, 3.95, 0x426778)
    part(-4.5, 3.16, 0, 3.06, .15, 4.21, pale)
    for (let i = 0; i <= 5; i++) {
      part(-2.5 + i * 1.58, .64, 0, .27, 1.08, 1.65, steel)
      part(-2.5 + i * 1.58, 1.22, 0, .29, .11, 1.74, dark)
    }
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#145949'
    ctx.fillRect(0, 0, 1024, 128)
    ctx.fillStyle = '#fff4d3'
    ctx.font = 'bold 82px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 512, 66)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const plate = new T.Mesh(new T.PlaneGeometry(9.6, 1.2), new T.MeshBasicMaterial({map}))
    plate.position.set(u, 4.08, side * 38.48)
    plate.rotation.y = side === 1 ? Math.PI : 0
    part(0, 4.08, -3.39, 9.7, 1.3, .24, green)
    if (side < 0) {
      // The campus entrance faces the north-south road to the library.
      const rotation = new T.Matrix4().makeTranslation(u, 0, -42)
        .multiply(new T.Matrix4().makeRotationY(-site.rotation.y))
        .multiply(new T.Matrix4().makeTranslation(-u, 0, 42))
      for (const {transform} of blocks.slice(start)) transform.premultiply(rotation)
      plate.applyMatrix4(rotation)
    }
    site.add(plate)
  }
  gate(1, -52, '中山大学  明德园北门')
  gate(-1, 97, '中山大学  教学区南门')

  function walk(x1, z1, x2, z2, width) {
    const dx = x2 - x1, dz = z2 - z1
    box((x1 + x2)/2, .04, (z1 + z2)/2, width, .08, Math.hypot(dx, dz), 0xd2c5ab, 0, Math.atan2(dx, dz))
  }
  walk(-54, 47, -66, 85, 8)
  walk(-53, 34, -53, 23, 6)
  walk(97, -42, 90, -23, 7)
  walk(-64, 24, 9, 24, 3.5)
  walk(-33, -24, 101, -24, 3.5)
  walk(31, -37, 98, -34, 5.5)
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), blocks.length)
  const color = new T.Color()
  blocks.forEach(({transform, color: tint}, i) => {
    mesh.setMatrixAt(i, transform)
    mesh.setColorAt(i, color.setHex(tint))
  })
  mesh.castShadow = mesh.receiveShadow = true
  site.add(mesh)
  scene.add(site)
}
