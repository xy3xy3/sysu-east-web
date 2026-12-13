import * as THREE from 'three'

const stone = 0xc4b7a4, cream = 0xf1e7ce, brick = 0xad5039, trim = 0x834137
const glass = 0x415d64, metal = 0x445355, jade = 0x376e5c

// In the 01:52 view of the single-take flight the street turns outside the
// west end of Zhishan 2. The paths to both dining halls meet behind the gate.
export function buildEastGate(scene) {
  const gate = new THREE.Group()
  gate.name = 'East residential gate'
  gate.position.set(889, 0, 1555)
  gate.rotation.y = -Math.PI / 4
  scene.add(gate)
  const blocks = [], greenery = []
  function box(x, z, width, depth, base, height, color, turn = 0, pitch = 0) {
    blocks.push([x, z, width, depth, base, height, color, turn, pitch])
  }

  // Local +z points southwest into the campus. Continue just the short
  // approach here so that the two residential lanes remain separate.
  box(0, 1, 19.5, 20, 0, .056, 0xc49c88)
  box(0, 3.4, 9.5, 24.84, .053, .026, 0x828b91)
  for (const side of [-1, 1]) {
    box(side*4.79, 1, .19, 18.6, .054, .13, stone)
    box(side*4.22, 1.4, .12, 17.4, .081, .018, cream)
    for (let i = 0; i < 4; i++) {
      box(side*(5.4 + i*1.22), 1, .085, 19.9, .057, .014, 0xf2d2b3)
    }
    for (let i = -4; i <= 4; i++) {
      box(side*7.2, i*2.05, 4.76, .085, .057, .014, 0xf2d2b3)
    }
    box(side*2.05, 6.63, .26, 3.15, .08, .018, cream)
    for (const s of [-1, 1]) {
      box(side*2.05 + s*.32, 6.63 + side*.94, .24, 1.4, .08, .018, cream, s*side*.5)
    }
    for (let i = 0; i < 6; i++) {
      box(side*(.33 + .69*i), -5.5, .36, 2.25, .08, .02, 0xf7f7e9)
    }
  }

  function pier(x, h) {
    box(x, 0, 1.28, 2.23, .055, h, brick)
    box(x, 0, 1.47, 2.42, .055, .52, stone)
    box(x, 0, 1.54, 2.49, .58, .14, cream)
    box(x, 0, 1.5, 2.51, h - .52, .21, trim)
    box(x, 0, 1.61, 2.55, h - .31, .31, cream)
    for (const s of [-1, 1]) box(x + s*.49, 0, .091, 2.29, .72, h - 1.25, 0xce7151)
  }
  for (const sign of [-1, 1]) {
    pier(sign*5.14, 5.21)
    pier(sign*10.55, 3.76)
    box(sign*7.98, 0, 6.04, 3.24, 3.76, .49, brick)
    box(sign*7.98, 0, 6.32, 3.58, 4.25, .17, cream)
    for (const slope of [-1, 1]) {
      box(sign*7.98, slope*.99, 6.72, 2.1, 4.54, .16, jade, 0, slope*.25)
      for (let i = -10; i <= 10; i++) {
        box(sign*7.98 + i*.31, slope*.99, .075, 2.14, 4.7, .055, 0x689779, 0, slope*.25)
      }
    }
    box(sign*7.98, 0, 6.76, .26, 4.92, .18, jade)
  }
  // A shallow lintel keeps the entrance lower than the first two dorm floors.
  box(0, 0, 12.08, 2.68, 5.21, 1.22, brick)
  box(0, 0, 12.52, 2.98, 6.43, .14, trim)
  box(0, 0, 12.72, 3.12, 6.57, .19, cream)
  box(0, 0, 12.11, 2.5, 6.76, .055, stone)
  box(0, -1.37, 5.38, .16, 5.31, 1, 0x74372c)
  if (typeof document !== 'undefined') {
    // The footage doesn't resolve the original lettering.
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    ctx.font = 'bold 103px "STKaiti", "KaiTi", "Noto Serif CJK SC", serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffe6a7'
    ctx.fillText('中 山 大 学', 320, 101)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.87, .98),
      new THREE.MeshBasicMaterial({ map, alphaTest: .42 }))
    sign.rotation.y = Math.PI
    sign.position.set(0, 5.82, -1.47)
    gate.add(sign)
  }

  // Recessed booth, shade and pedestrian rails on the Zhishan side.
  box(8.47, .15, 2.84, 3, .08, 1.08, cream)
  box(8.47, .15, 2.78, 2.94, 1.16, 1.66, glass)
  box(8.47, .15, 3.21, 3.26, 2.82, .3, jade)
  for (const x of [7.12, 8.47, 9.82]) box(x, .15, .09, 3.05, 1.14, 1.69, 0xe7e0cb)
  for (const x of [-9.5, -7.79, -6.08, 6.25]) {
    box(x, .14, .16, 2.92, 1, .15, metal)
    for (const z of [-1.22, 1.46]) box(x, z, .16, .16, .06, 1, metal)
  }
  for (let i = -3; i <= 3; i++) {
    box(0, i*.82, .16, .16, .075, .91, 0xaf4938)
    box(0, i*.82, .175, .175, .69, .15, cream)
  }
  box(0, 0, .16, 5.35, .985, .09, trim)

  for (const side of [-1, 1]) {
    // Turn the wall to follow the corner instead of crossing either street.
    const angle = -side*Math.PI/4
    const c = Math.SQRT1_2
    const inset = side > 0 ? 2.4 : 0
    if (side > 0) {
      box(8.7, -1.8, .59, 1.42, 0, 2.16, brick)
      box(8.7, -1.8, .68, 1.5, 2.16, .15, cream)
    }
    for (let i = 0; i < 5; i++) {
      const x = side*(11.06 + (i + .5)*4*c - inset), z = -(i + .5)*4*c - inset
      box(x, z, 4, .5, 0, .42, stone, angle)
      box(x, z, 4, .13, 1.86, .11, metal, angle)
      for (let j = -4; j <= 4; j++) {
        box(x + j*.4*c, z - side*j*.4*c, .08, .08, .42, 1.59, metal)
      }
      box(x + side*2*c, z - 2*c, .5, .59, 0, 2.14, brick, angle)
      box(x + side*2*c, z - 2*c, .65, .7, 2.14, .13, cream, angle)
      box(x + side, z + 1, 3.94, 1.85, 0, .86, 0x547e36, angle)
      for (let j = -1; j <= 1; j++) {
        greenery.push([x + side + j*c*1.3, z + 1 - side*j*c*1.3,
          1.94, 1.9, .5, 1.16, j ? 0x6f9941 : 0x80a44c])
      }
    }
    box(side*8.46, -5.68, 1.86, 5.38, .07, .45, stone)
    box(side*8.46, -5.68, 1.96, 5.49, .52, .13, cream)
    box(side*8.46, -5.68, 1.75, 5.24, .65, .46, 0x638536)
    for (let i = 0; i < 8; i++) {
      for (let j = -1; j <= 1; j++) {
        greenery.push([side*8.46 + j*.55, -8 + i*.66, .66, .67, .93, .51,
          (i + j)%3 ? 0xd9523f : 0xffab52])
      }
    }
  }

  const material = new THREE.MeshLambertMaterial()
  const obj = new THREE.Object3D(), tint = new THREE.Color()
  for (const [geometry, parts] of [[new THREE.BoxGeometry(), blocks], [new THREE.IcosahedronGeometry(.5, 1), greenery]]) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length)
    parts.forEach(([x, z, w, d, base, h, color, a = 0, pitch = 0], i) => {
      obj.position.set(x, base + h/2, z)
      obj.scale.set(w, h, d)
      obj.rotation.set(pitch, -a, 0, 'YXZ')
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, tint.setHex(color))
    })
    mesh.castShadow = mesh.receiveShadow = true
    gate.add(mesh)
  }
}
