import * as THREE from 'three'
import { forecourtHeight } from './library-grade.js'
import { facadeFinish } from './facade-finish.js'

// Coordinates are in the reduced (1564 px wide) plan. Positive angles follow
// the clockwise rotation on the map, and y is the elevation of the base.
const brick = 0xc56d50, trim = 0xedd2bc, white = 0xfff9ee, pale = 0xe8dfcd
const glass = 0x426174, lightGlass = 0x62849b, dark = 0x334c5b
const terrace = 0xd6c8b7, stone = 0xd8bca3, oxide = 0x984d3e
const halfPi = Math.PI / 2
const sides = [-1, 1]

function construction(scene) {
  const cube = new THREE.BoxGeometry()
  const column = new THREE.CylinderGeometry(.5, .5, 1, 16)
  const shrub = new THREE.IcosahedronGeometry(.5, 1)
  const material = new THREE.MeshLambertMaterial()
  const facade = facadeFinish({trim:true})
  const group = new THREE.Group()
  scene.add(group)
  const batches = new Map()
  function at(x = 0, z = 0, rotation = 0) {
    const c = Math.cos(rotation), s = Math.sin(rotation)
    const box = (dx, dz, width, depth, y, h, color, a = 0, geometry = cube) => {
      if (!batches.has(geometry)) batches.set(geometry, [])
      batches.get(geometry).push([
        x + dx*c - dz*s, y + h/2, z + dx*s + dz*c,
        width, h, depth, color, -a - rotation
      ])
    }
    box.round = (dx, dz, diameter, base, h, color) =>
      box(dx, dz, diameter, diameter, base, h, color, 0, column)
    box.bush = (dx, dz, diameter, base, h, color) =>
      box(dx, dz, diameter, diameter, base, h, color, 0, shrub)
    return box
  }
  function finish(name) {
    const transform = new THREE.Object3D(), tint = new THREE.Color()
    for (const [geometry, list] of batches) {
      const mesh = new THREE.InstancedMesh(geometry, geometry === cube || geometry.userData.facadeFinish ? facade : material, list.length)
      mesh.name = name
      list.forEach(([x, y, z, w, h, d, color, angle], i) => {
        transform.position.set(x, y, z)
        transform.rotation.y = angle
        transform.scale.set(w, h, d)
        transform.updateMatrix()
        mesh.setMatrixAt(i, transform.matrix)
        mesh.setColorAt(i, tint.setHex(color))
      })
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    batches.clear()
  }
  function lettering(x, y, z, w, h, title, color) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 256
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = color
    ctx.font = 'bold 184px "STKaiti", "KaiTi", "Noto Serif CJK SC", serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(title, 512, 130, 965)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map, alphaTest: .35 }))
    sign.rotation.y = Math.PI
    sign.position.set(x, y, z)
    group.add(sign)
  }
  return { at, finish, lettering }
}

function northGate({ at, finish, lettering }) {
  const b = at(939, 253)
  const granite = 0xe1c9ad
  for (let i = 0; i < 5; i++) {
    b(0, 0, 39 - i*.64, 12.7 - i*.82, i*.17, .17, i === 4 ? 0xddd4bf : pale)
  }
  // The 2021 footage at 05:45 shows two parallel rows of six stone posts.
  for (const z of [-2.55, 2.55]) {
    for (const x of [-15, -10, -4, 4, 10, 15]) {
      const h = Math.abs(x) === 4 ? 14.6 : Math.abs(x) === 10 ? 13.3 : 12
      b(x, z, 1.9, 3.75, .85, .57, 0xb99882)
      b(x, z, 1.5, 2.96, 1.42, 1.29, stone)
      b(x, z, 1.36, 2.33, 2.71, .62, granite)
      b(x, z, 1.12, 1.18, 3.33, h - 3.33, granite)
      for (const y of [3.33, h - 1.38, h - .64]) b(x, z, 1.46, 1.52, y, .33, stone)
      b.round(x, z, .88, h, .56, granite)
      b.round(x, z, 1.19, h + .55, .56, granite)
      b.round(x, z, .64, h + 1.11, .33, granite)
      b.round(x, z, .32, h + 1.44, .25, granite)
    }
    for (const [x, w, y] of [[0, 8, 11], [7, 6, 10.4], [12.5, 5, 9.7]]) {
      for (const sign of x ? sides : [1]) {
        b(x*sign, z, w, 1, y - 1, 2.55, granite)
        b(x*sign, z, w + 1.5, 1.45, y + 1.5, .46, stone)
        b(x*sign, z, w, 1.34, y - 1.1, .31, stone)
      }
    }
  }
  lettering(939, 11.34, 249.9, 6.78, 1.98, '學大山中立國', '#5b3528')
  for (let i = -8; i <= 8; i++) {
    b.bush(i*2.48, 21, 2.6, 0, 1.9, Math.abs(i) > 5 ? 0x99b145 : 0x5e8632)
  }
  for (const side of sides) {
    for (const x of [4, 10, 15]) b(side*x, 0, 1, 5, 9.17, .8, granite)
    for (const z of [-5, 5]) {
      b(side*19, z, 1.7, 3.4, 0, .75, stone)
      b(side*19, z, 1.56, 3.2, .75, 1.1, 0x7c9c37)
    }
    // A pedestrian and bicycle exit on each side of the gate forecourt.
    for (const i of [0, 1, 4]) b.bush(side*(22 - i*i*.06), 9 + i*2.52, 2.9, 0, 2, 0x79953c)
    for (let i = 0; i < 5; i++) {
      b.round(side*21.7, -38 + i*8.1, .88, 0, .9, granite)
      b.bush(side*21.7, -38 + i*8.1, 2, .63, 1.69, i%2 ? 0x7e9a37 : 0x507a31)
    }
    // Covered pedestrian openings with a smaller guard booth to one side.
    const g = at(939 + side*43, 226)
    for (const edge of sides) {
      g(edge*2.63, 0, 1.1, 6, 0, 4.98, brick)
      g(edge*2.63, 0, 1.28, 6.3, 0, .57, stone)
      g(edge*2.63, 0, 1.28, 6.3, 4.49, .47, trim)
      g(edge*.92, 0, .38, 2.2, 0, 1.18, 0x939a98)
    }
    g(side*5, 0, 4, 5.7, 0, 3.87, brick)
    g(side*5, 0, 3.35, 5.96, 1.32, 1.9, glass)
    g(side*5, 0, 4.7, 6.41, 3.87, .41, 0x426c50)
    g(0, 0, 7.9, 7.1, 4.96, .45, white)
    for (let i = 0; i < 5; i++) {
      g(0, 0, 9.3 - i*.87, 8.5 - i*1.42, 5.41 + i*.4, .4, 0x446f5a)
    }
    g(0, 0, 6.5, 1, 7.41, .53, 0x365b46)
    for (const x of sides) {
      for (const z of sides) g(x*4.35, z*3.92, .69, .69, 5.74, .75, 0x365b46)
    }
  }
  finish('North gate')
}

function palmRow(b) {
  // A ridged, arched frond is instanced around each trunk.
  const frond = new THREE.BufferGeometry()
  const points = [], triangles = []
  for (let i = 0; i <= 5; i++) {
    const t = i/5, width = .03 + .52*Math.sin(t*Math.PI)
    const y = 6*t - 7*t*t
    points.push(t, y - width*.65, -width, t, y, 0, t, y - width*.65, width)
    if (i < 5) {
      for (const k of [3*i, 3*i + 1]) {
        triangles.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
      }
    }
  }
  frond.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  frond.setIndex(triangles)
  frond.computeVertexNormals()
  const colors = [0x427239, 0x508244, 0x6d983e, 0x537832]
  for (const side of sides) {
    b(side*38, -68.5, 36.7, 12.5, 0, .4, pale)
    b(side*38, -68.5, 36, 11.8, .4, .18, 0x527636)
    for (let i = 0; i < 8; i++) {
      const x = side*(22.5 + 4.43*i)
      const y = 13.6 + Math.sin(i*7 + side)
      b.round(x, -65, .58, .55, y - .55, 0x9c907a)
      b.round(x, -65, .65, y - 1, 1.32, 0x77914d)
      for (let j = 0; j < 11; j++) {
        const length = j > 7 ? 2.08 : 3.2
        const scale = j > 7 ? 1.68 : 1
        b(x, -65, length, .99, y - scale/2, scale, colors[j%4], i + j*2.4, frond)
      }
      b.bush(x, -71.7, 1.85, .55, 1.54, colors[i%4])
      b.bush(x + side*1.1, -70, 1.3, .55, 1.07, 0x6e9e40)
    }
  }
}

function librarySteps(b) {
  // Three flights per side with continuous stone parapets and two landings.
  const run = 4.4, rise = 2.4
  const rail = new THREE.BoxGeometry(.56, 1.27, Math.hypot(run, rise) + .43)
    .rotateX(-Math.atan2(rise, run))
  for (const side of sides) {
    const x = side*7.3
    for (let flight = 0; flight < 3; flight++) {
      const start = -62 + flight*5.9
      for (let i = 0; i < 12; i++) {
        const z = start + (i + .5)*run/12
        const top = (flight + (i + 1)/12)*rise
        b(x, z, 9, run/12, 0, top, stone)
        b(x, z - .15, 9.02, .084, top - .05, .065, trim)
      }
      b(x, start + run + .75, 9, 1.5, 0, rise*(flight + 1), stone)
      for (const edge of [side*2.8, side*11.8]) {
        b(edge, start + run/2, 1, 1, flight*rise + rise/2 - .15, 1, 0xab775b, 0, rail)
        b(edge, start + run + .75, .58, 1.45, 0, rise*(flight + 1) + .95, 0xab775b)
      }
    }
    for (const edge of [side*2.8, side*11.8]) {
      b.round(edge, -62, 1.3, 0, 1.51, 0xb8815e)
      b.round(edge, -62, .47, 1.51, .61, 0x625949)
      b.bush(edge, -62, .64, 2.1, .64, white)
    }
  }
  b(0, -53.5, 5.25, 16.8, 0, .65, 0x507e41)
  for (let i = 0; i < 9; i++) {
    b.bush(i%2 ? -1 : 1, -60 + i*1.65, 2.75, .53, 1.76, i%3 ? 0x527936 : 0x679342)
  }
  b(0, -43.3, 24, 5.4, 0, 7.2, stone)
  b(0, -41.5, 23.8, 1.1, 7.2, 4.8, dark)
  b(0, -42.3, 23.8, 1.5, 11.64, .68, white)
  for (let i = -5; i <= 5; i++) b(i*2.1, -42.1, .13, .29, 7.2, 4.44, lightGlass)
}

function library({ at, finish, lettering }) {
  const b = at(940, 779)
  const red = 0xc96742, roof = 0xe78752
  // Exposed lower storey on the downhill (south) side of the library.
  b(0, 0, 102.8, 93.8, -forecourtHeight-.15, forecourtHeight+.15, 0x995b49)
  b(0, 0, 103, 94, -.42, .42, stone)
  for (const side of sides) {
    for (let i=0; i<8; i++) {
      b(side*(12+i*5), 47, 3.7, .25, -2.85, 1.65, glass)
      b(side*(12+i*5), 47.1, .13, .26, -2.85, 1.65, trim)
    }
    b(side*51.45, 33, .3, 24, -2.03, 1, dark)
  }
  b(0,47,16,.4,-forecourtHeight,3.4,dark)
  b(0,48,18,2.7,-1,.24,trim)
  for (let i=-4; i<=4; i++) b(i*1.9,47.3,.16,.16,-forecourtHeight,3.3,white)
  // Outer brick frame, clerestory, and the four sides of the atrium.
  b(0, 0, 103, 94, 0, 1, stone)
  b(0, 2, 100, 86, 1, 10, 0x9d5544)
  b(0, 2, 100, 86, 11, 1, trim)
  b(0, -1, 53, 48, 12, 1, terrace)
  // Glazed skylight beneath the central roof opening in the overhead footage.
  const dome = new THREE.SphereGeometry(.5, 16, 8, 0, Math.PI*2, 0, halfPi).translate(0, -.5, 0)
  b.round(0, 1, 16.6, 13, .8, dark)
  b(0, 1, 16, 16, 13.8, 8, 0x528889, 0, dome)
  for (const side of sides) {
    b(side*37, 0, 26, 70, 12, 27, dark)
    b(side*49, 0, 4.5, 94, 1, 40, red)
    b(side*51, 0, 1, 58, 6, 30, glass)
    b(side*39, 0, 24, 95, 39, 2.4, roof)
    b(0, 34*side, 54, 27, 39, 2.4, roof)
    b(0, 29*side, 49, 15, 12, 27, glass)
    b(0, 47.2*side, 102, 1, 38.5, 2.3, red)
    b(0, 46.25*side, 102, 2, 41.4, .42, 0xf3a36d)
    b(17*side, 0, 13.1, 44, 13, 21.4, 0x427879)
    b(17*side, 0, 13.2, 44, 34.4, .64, pale)
    b(0, 18*side, 21, 7.1, 13, 21.4, glass)
    b(0, 18*side, 21, 7.2, 34.4, .64, pale)
    for (let i = 0; i < 4; i++) {
      b(10.5*side, 0, .29, 30, 18 + i*4.5, .39, 0x5a9391)
      b(0, 14.5*side, 21, .52, 18 + i*4.5, .75, trim)
    }
    for (let i = 0; i < 6; i++) {
      const y = 6 + 5*i
      b(51.5*side, 0, .76, 60, y, .62, trim)
      b(24*side, 0, 1, 45, y + 5, 1, pale)
      b(0, 22*side, 49, 2, y + 5, 1, pale)
    }
    for (let i = -5; i <= 5; i++) b(side*52, i*5.6, .9, .85, 6, 30, brick)
    // Rear reading rooms.
    b(side*29, 40, 34, 12, 1, 38, red)
    b(side*25, 46, 24, 1.3, 7, 26, white)
    for (let i = 0; i < 6; i++) b(side*25, 46.7, 23, .5, 8 + 4.2*i, 2.5, glass)
    for (let i = 0; i < 5; i++) b(side*(13 + 6*i), 47, .5, .7, 7, 26, white)
  }
  // The close overhead reference shows one tiled deck with a circular
  // glazed opening and a separate slim rectilinear skylight. Preserve the
  // original slab widths/elevation; this is a render skin over the central
  // shaft, not a new walkable surface.
  const tiledDeck = new THREE.Shape([
    new THREE.Vector2(-27.001,-20.501),new THREE.Vector2(27.001,-20.501),
    new THREE.Vector2(27.001,20.501),new THREE.Vector2(-27.001,20.501),
  ])
  const openingRadius=8.3, openingZ=1
  tiledDeck.holes.push(new THREE.Path(Array.from({length:16},(_,i)=>{
    const a=i*Math.PI/8
    return new THREE.Vector2(openingRadius*Math.cos(a),-openingZ-openingRadius*Math.sin(a))
  })))
  const skin=new THREE.ShapeGeometry(tiledDeck).rotateX(-halfPi)
  skin.userData.facadeFinish=true
  b(0,0,1,1,40.902,1,roof,0,skin)
  b.round(0,openingZ,openingRadius*2+.012,41.397,.064,0x36515e)
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/8
    b(0,openingZ,16.51,.041,41.461,.055,0x8b9ca0,a)
  }
  b(0,28,19.3,11.6,41.4,.24,0x4b504d)
  b(0,28,18.94,11.24,41.64,.13,0x415e6b)
  for(let i=-5;i<=5;i++) b(i*1.72,28,.045,11.25,41.77,.025,0x93a4a6)
  for(let i=-5;i<=5;i++) b(0,28+i*1.04,18.95,.048,41.77,.025,0x93a4a6)
  b(0, 42, 24, 8, 1, 38, glass)
  b(0, -37, 93, 6, 12, 26, dark)
  b(0, -40, 24, 4, 12, 26, 0x3a6876)
  for (let y = 15; y < 37; y += 4.5) {
    b(0, -42, 24, .56, y, .48, lightGlass)
    b(0, 46, 24, .85, y, .48, lightGlass)
  }
  for (const x of [-9, -6, 6, 9]) b(x, -42, .22, .71, 12, 26, lightGlass)
  lettering(940, 32, 736.5, 18, 3.6, '中山大学图书馆', '#eadcba')
  for (const side of sides) {
    b(12*side, -42, 1.65, 6, 7.2, 31.3, white)
    b(43*side, -44, 2.7, 4, 1, 33, white)
    b(30*side, -43, 35.5, 4, 1, 6.2, 0xa25a3d)
    b(30*side, -44.8, 35.5, .64, 2.1, .45, trim)
    b(30*side, -43, 35.5, 4.35, 7.2, .28, stone)
    b(30*side, -41.65, 35.5, 1.4, 7.48, 4.7, dark)
    // Each leaf of the open book is a sequence of small curved bays.
    const page = t => [side*(12.5 + t*30.5), -42.3 - 7.2*(2*t - t*t)]
    for (let i = 0; i < 16; i++) {
      const [x0, z0] = page(i/16), [x1, z1] = page((i + 1)/16)
      const leaf = at(940 + (x0 + x1)/2, 779 + (z0 + z1)/2,
        Math.atan((z1 - z0)/(x1 - x0)))
      leaf(0, 0, Math.hypot(x1 - x0, z1 - z0) + .08, 2.1, 12.1, 22.65, white)
      for (let floor = 0; floor < 4; floor++) {
        for (const dy of [0, 1.46]) {
          leaf(0, -1.06, 1.23, .24, 13.52 + floor*5.29 + dy, .99, glass)
        }
      }
    }
  }
  librarySteps(b)
  palmRow(b)
  finish('East campus library')
}

function panels(b, width, depth, y) {
  const count = Math.max(1, Math.floor(width / 5.1))
  for (let n = 0; n < count; n++) {
    b((n - (count - 1)/2)*5.1, 0, 4.73, depth, y, .45, 0x54748a)
  }
}

// A wing is defined by its centreline endpoints. The exposed ribs cover the
// continuous glass ribbons, keeping the number of window solids manageable.
function wing(at, x0, z0, x1, z1, d, floors, style = 'college') {
  const width = Math.hypot(x1 - x0, z1 - z0)
  const b = at((x0 + x1)/2, (z0 + z1)/2, Math.atan2(z1 - z0, x1 - x0))
  const lecture = style === 'lecture', science = style === 'science'
  const wall = lecture ? white : science ? 0xb96548 : brick
  const h = floors*4.15 + .9
  b(0, 0, width, d, 0, h, wall)
  b(0, 0, width + .4, d + .5, .2, 1, stone)
  b(0, 0, width + .68, d + .94, h, .66, white)
  b(0, 0, width - 1.35, d - 1.35, h + .66, .28, terrace)
  for (let i = 0; i < floors; i++) {
    const y = 1.75 + i*4.15
    b(0, 0, width - 2.4, d + .38, y, i ? 2.32 : 2.88, i%3 === 1 ? lightGlass : glass)
    if (d > 8) b(0, 0, width + .42, d*.64, y, 2.28, glass)
    if ((science && i > 2) || i === floors - 1 || lecture) {
      b(0, 0, width - 2.2, d + 1.05, y - .67, .69, pale)
    }
  }
  const bays = Math.max(2, Math.round(width/(science ? 7.9 : 5.6)))
  for (let j = 0; j <= bays; j++) {
    const x = (width - 2.8)*(j/bays - .5)
    b(x, 0, lecture ? .95 : 1.25, d + 1.35, 1.2, h - 1.2, lecture ? white : wall)
    if (j < bays && width > 17) b(x + (width - 2.8)/(2*bays), 0, .22, d + .62, 1.3, h - 1.3, pale)
  }
  for (const side of sides) {
    b(0, side*(d/2 - .27), width, .45, h + .66, .95, pale)
    if (width > 35) {
      b(side*(width/2 - 4), 0, 6.5, d - 3, h + .9, 2.55, lecture ? white : brick)
      b(side*(width/2 - 4), 0, 7, d - 2.5, h + 3.44, .35, pale)
    }
  }
  if (width > 38) {
    if (style === 'college') {
      for (let x = -width/2 + 11; x < width/2 - 8; x += 7) {
        b(x, 0, 2.1, 1.7, h + .94, 1.2, white)
        b(x, 0, 1.59, 1.32, h + 2.14, .22, 0x929c98)
      }
    } else panels(b, width - 20, d*.52, h + .94)
  }
}

function arcade(at, x0, z0, x1, z1, floors = 3, open = false) {
  const w = Math.hypot(x1 - x0, z1 - z0)
  const b = at((x0 + x1)/2, (z0 + z1)/2, Math.atan2(z1 - z0, x1 - x0))
  for (let i = 1; i <= floors; i++) {
    b(0, 0, w, 5, 4.15*i, .92, i === floors ? white : trim)
    if (i < floors && open) {
      for (const side of sides) {
        b(0, side*2.13, w, .16, 4.15*i + 1, .83, lightGlass)
        b(0, side*2.13, w, .24, 4.15*i + 1.83, .12, white)
      }
    } else if (i < floors) b(0, 0, w, 4.08, 4.15*i + .9, 3.28, glass)
  }
  const count = Math.ceil(w/7)
  for (let i = 0; i < count; i++) {
    const x = w*((i + .5)/count - .5)
    for (const side of sides) b(x, side*2.1, .85, .85, 0, 4.15*floors, pale)
  }
}

function stairWindow(b, x, z, angle) {
  b(x, z, 2.44, .63, 1, 19.3, white, angle)
  b(x, z, 1.42, .85, 1.4, 18.5, glass, angle)
  for (const y of [1.25, 17.5]) {
    b(x, z, 3.42, .92, y, 3.1, white, angle)
    b(x, z, 2.62, 1.04, y + .38, 2.34, dark, angle)
  }
}

function teaching({ at, finish }) {
  const rows = [[469, 1132], [514, 1124], [565, 1117], [613, 1114], [663, 1105]]
  for (const [i, [z, end]] of rows.entries()) {
    wing(at, 1032, z, end, z, i === 0 ? 12 : 15, 5, 'lecture')
    const entry = at(1036, z)
    entry(0, 0, 13, 20, 0, 23.5, brick)
    stairWindow(entry, -6.5, 0, halfPi)
    entry(0, 0, 13.2, 20.15, 21.5, 2.1, white)
    entry(0, 0, 13.45, 20.5, 23.5, .6, white)
    if (i === 0) continue
    const prev = rows[i - 1][0]
    arcade(at, 1036, prev, 1036, z, 5, true)
    arcade(at, end - 3, prev, end - 3, z, 4, true)
    wing(at, end - 2, z - 11, [0, 1153, 1158, 1148, 1133][i], z - 11, 17, 3, 'lecture')
    const hall = at(1024, (prev + z)/2)
    hall(0, 0, 20, 16.5, 0, 12.55, pale)
    hall(0, 0, 20.6, 17.1, 12.55, .69, white)
    hall(0, 0, 19.2, 15.8, 13.24, .16, terrace)
    for (let n = -2; n <= 2; n++) {
      hall(7.6, n*2.5, 1.3, 2, 13.4, 1.15, white)
      hall(-10, n*2.7, .43, 2.26, 9.64, 1.25, glass)
      hall(n*3.2, 0, 2.6, 17, 5.6, 2.13, lightGlass)
      hall(n*3.2, 0, 2.6, 17, 9.67, 1.48, glass)
    }
    hall(-10, 0, .65, 6.6, .6, 3.26, dark)
    hall(-11.4, 0, 3.6, 7.4, 3.9, .44, white)
    for (let j = 0; j < 4; j++) hall(-11.4, 0, 3.8 - j*.5, 8 - j*.38, j*.15, .15, stone)
  }
  finish('Public teaching buildings')
}

function administration({ at, finish }) {
  wing(at, 813, 476, 869, 476, 13, 5, 'admin')
  wing(at, 820, 481, 820, 525, 14, 5, 'admin')
  wing(at, 815, 522, 867, 522, 9, 4, 'admin')
  wing(at, 862, 481, 862, 534, 14, 5, 'admin')
  wing(at, 815, 568, 869, 568, 14, 5, 'admin')
  wing(at, 861, 570, 861, 617, 14, 5, 'admin')
  const b = at()
  for (const x of [819, 863]) {
    b(x, 470, 12, 5, 0, 21.65, brick)
    b(x, 470, 12.4, 5.4, 21.65, .63, pale)
    stairWindow(b, x, 467.5, 0)
  }
  b(851, 545, 36, 27, 16, 1.1, terrace)
  b(850, 545, 25, 16, 17.1, 1.6, 0x729ca9)
  b(865, 545, 9, 30, 16, 6.8, brick)
  b(865, 545, 9.4, 30, 22.8, .65, pale)
  for (let j = 0; j < 4; j++) b(866, 545, 11.5 - j*.8, 29 - j*.5, j*.15, .15, stone)
  for (let z = 532; z <= 558; z += 6.5) {
    for (const x of [867, 836]) {
      b.round(x, z, 1.55, 0, 16, white)
      b.round(x, z, 1.82, 0, 1.98, 0xb47b63)
    }
    b(850, z, 27, .47, 18.7, .44, pale)
  }
  b(843, 586, 28, 27, 0, 16.25, terrace)
  for (let i = 0; i < 12; i++) {
    const a = (i + .5)*halfPi/12
    const arc = at(855 - 35*Math.sin(a), 571 + 35*Math.cos(a), a)
    arc(0, 0, 5.24, 14.5, 0, 19.8, dark)
    for (let j = 0; j <= 4; j++) arc(0, 0, 5.7, 15.4, j*4.1, .82, j ? trim : stone)
    arc(0, 0, 5.76, 15.8, 19.8, .96, brick)
    arc(0, 0, 5.91, 16.1, 20.76, .52, pale)
    arc(0, 0, 4.4, 8.1, 21.28, .36, 0x56738b)
  }
  // A stepped west forecourt: the bridge lands at path level, between
  // the low waterfront promenade and the podium under the colonnade.
  b(806.6, 540, 13.6, 98, 0, .09, terrace)
  b(797.3, 540, 5.7, 94, -3.2, 1.12, 0xbba893)
  b(794.6, 540, .35, 94, -2.13, .22, pale)
  for (const z of [514, 568]) {
    b(806, z, 22, 7, 2.6, .65, stone)
    b(798, z, 7, 10, -3, 11, brick)
    b(798, z, 8, 11, 8, .44, white)
    b(794.45, z, .14, 6.1, .4, 5.8, glass)
    for (let j = 0; j < 14; j++) {
      const y = -2.08 + (j+1) * .155
      b(795.1 + j * .35, z + 11, .37, 9, -2.15, y + 2.15, stone)
      b(795.1 + j * .35, z + 11, .39, 9, y, .04, pale)
    }
  }
  b(837, 543.5, 30, 31, 0, 3.1, 0xa68369)
  b(837, 543.5, 30.4, 31.4, 3.1, .15, terrace)
  b(809, 543.5, 14, 30, 0, .11, stone)
  for (let j = 0; j < 20; j++) {
    const x = 813 + j * .39 + (j >= 10 ? 1.6 : 0)
    const top = .1 + (j+1) * .1575
    const w = j === 9 ? 2.01 : .4
    const cx = j === 9 ? x + .8 : x
    b(cx, 543.5, w, 30, 0, top, stone)
    b(cx, 543.5, w + .05, 30, top, .045, 0xeadcc3)
    for (const z of [529.2, 543.5, 557.8]) {
      b(cx, z, w, 1.45, top, .38, 0xc4ad97)
      b(cx, z, w, 1.24, top + .38, .52, 0x6c943e)
    }
  }
  // The low landing and edge are visible from the western bridge.
  for (let z = 494; z < 586; z += 2.4) {
    if (Math.abs(z - 534) < 7 || Math.abs(z - 525) < 5 || Math.abs(z - 579) < 5) continue
    b(800.2, z, .18, .18, .09, 1, pale)
    b(800.2, z, .16, 2.4, 1.09, .12, white)
  }
  finish('Administration and conference centre')
}

function science({ at, finish }) {
  const a = .303
  const x = 1205, z = 641
  const b = at(x, z, a)
  const p = (dx, dz) => [x + Math.cos(a)*dx - Math.sin(a)*dz, z + Math.sin(a)*dx + Math.cos(a)*dz]
  const bar = (u, v, s, t, d, n) => wing(at, ...p(u, v), ...p(s, t), d, n, 'science')
  for (const side of sides) {
    bar(-35, 118*side, 35, 118*side, 16, 9)
    for (const edge of sides) {
      bar(edge*26, 41*side, edge*26, 112*side, 18, 9)
      bar(edge*26, 29*side, edge*26, 44*side, 13, 8)
      b(31*edge, 117*side, 10, 20, 0, 39.8, brick)
      b(31*edge, 117*side, 10.5, 20.5, 39.8, .65, pale)
      for (let n = 0; n <= 2; n++) {
        b(edge*36, side*(111 + n*5.4), .7, .95, 1, 37, glass)
      }
    }
    // Recessed entrance with a screen of brick fins on each long side.
    b(side*31, 0, 5, 48, .3, 40, dark)
    b(side*35, 0, 8, 40, 39, 3, brick)
    b(side*36, 0, 18, 36, 10, 1.45, brick)
    for (let i = -4; i <= 4; i++) {
      b(side*35, i*3.75, 4, 1.9, 11, 28, brick)
      if (i%2) b(side*42, i*3.75, 1.5, 1.6, 0, 10, brick)
    }
    for (const end of sides) {
      b(side*33, end*27, 11, 16, 0, 42, brick)
      b(side*39, end*27, 1.4, 2.5, 1, 40, glass)
      b(side*34, end*27, 12, 16.5, 42, .8, pale)
    }
  }
  b(0, 0, 61, 67, 0, 41, brick)
  b(0, 0, 62, 68, 41, 1, terrace)
  b(0, 0, 56, 23, 42, 1.4, 0x7ca1ad)
  for (let i = -5; i <= 5; i++) b(i*5.4, 0, .56, 65, 42, 1.8, trim)
  for (const s of sides) {
    for (let j = 0; j < 4; j++) b(0, s*(14 + j*5.8), 63, .66, 42, 1.65, oxide)
  }
  finish('Xiaoyuan 1')
}

function clockTower(at) {
  const b = at(257, 1133, .85)
  b(0, 0, 11, 11, 0, 32, brick)
  b(0, 0, 11.5, 11.5, 26, .53, white)
  b(0, 0, 11.9, 11.9, 32, .81, white)
  b.round(0, 0, 8.9, 32.81, 4.7, glass)
  b.round(0, 0, 9.5, 37.5, .66, white)
  b.round(0, 0, 6.2, 38.16, 1.8, lightGlass)
  b.round(0, 0, 6.7, 39.96, .45, pale)
  for (let i = 0; i < 12; i++) {
    const a = 2*Math.PI*i/12
    b.round(4.4*Math.cos(a), 4.4*Math.sin(a), .44, 32.8, 4.7, white)
  }
  const dial = new THREE.CylinderGeometry(.5, .5, 1, 24).rotateX(halfPi)
  for (const side of sides) {
    b(0, 5.5*side, 2.8, .65, 1.4, 22, dark)
    for (let j = 0; j < 6; j++) b(0, 5.9*side, 3.2, .41, 3 + 3.6*j, .37, white)
    b(0, 5.5*side, 8.8, .4, 26.53, 5.47, dark)
    b(0, 5.84*side, 4.2, .45, 27.1, 4.2, white, 0, dial)
    b(.65, 6.12*side, 1.52, .3, 29.06, .28, dark)
    b(0, 6.12*side, .28, .3, 29.06, 1.82, dark)
  }
}

function westernColleges({ at, finish }) {
  const blocks = (rows) => rows.forEach(([x0, z0, x1, z1, d, floors = 5]) =>
    wing(at, x0, z0, x1, z1, d, floors))
  const links = (rows) => rows.forEach(row => arcade(at, ...row))
  // Yingyuan 1: paired courtyards and the round staircases overlooking the river.
  blocks([
    [600, 545, 690, 546, 11], [570, 580, 642, 581, 11],
    [642, 580, 671, 613, 18], [651, 597, 700, 559, 11, 4],
    [504, 618, 596, 619, 11], [480, 656, 544, 656, 13],
    [542, 655, 570, 691, 18], [551, 670, 602, 633, 11, 4],
  ])
  links([[640, 546, 640, 581, 5], [685, 547, 699, 564], [543, 617, 543, 657, 5],
    [589, 617, 604, 637], [598, 639, 652, 598]])
  for (const [x, z] of [[657, 596], [561, 671]]) {
    const b = at(x, z)
    b.round(0, 0, 13.4, 0, 28, white)
    for (let i = 0; i < 6; i++) b.round(0, 0, 13.62, 1.6 + i*4.26, 3, glass)
    b.round(0, 0, 11.3, 28, .21, terrace)
  }
  finish('Yingyuan 1')
  blocks([
    [363, 712, 363, 742, 10, 4], [368, 728, 389, 728, 26, 4],
    [316, 771, 397, 771, 18], [343, 819, 427, 821, 15],
    [425, 819, 451, 849, 15], [279, 862, 369, 865, 16],
    [372, 869, 392, 894, 16], [249, 911, 313, 911, 17],
    [315, 916, 335, 940, 15], [268, 966, 293, 946, 21, 4],
  ])
  links([[364, 737, 364, 773], [366, 770, 366, 820], [365, 820, 365, 865],
    [307, 863, 307, 913], [279, 913, 279, 953],
    [446, 848, 333, 934, 1]])
  finish('Yingyuan 2 and 3')
  blocks([
    [166, 1028, 247, 1028, 17], [174, 1043, 199, 1043, 17],
    [212, 1043, 240, 1043, 17], [149, 1092, 240, 1092, 19],
    [166, 1142, 247, 1142, 17], [174, 1158, 199, 1158, 17],
    [212, 1158, 240, 1158, 17],
  ])
  links([[238, 1030, 260, 1044, 3], [240, 1144, 257, 1133, 3]])
  for (let i = -6; i <= 6; i++) {
    const a = i*.126
    const bay = at(304 - 65*Math.cos(a), 1092 + 65*Math.sin(a), halfPi - a)
    const h = i < 0 ? 16 : 6
    bay(0, 0, 9.1, 6.5, h, 1.15, brick)
    bay(-4.15, 0, 1.52, 6.5, 0, h, brick)
    if (i < 0) {
      bay(0, 0, 8.6, 4.3, 5, 11, glass)
      for (const y of [4.8, 9, 13, 16.9]) bay(0, 0, 9, 6.9, y, .71, white)
      bay(4.15, 0, 1.1, 7, 6, 11, white)
    }
  }
  clockTower(at)
  finish('Yingyuan 4 and clock tower')

  blocks([
    [798, 764, 840, 764, 22], [805, 764, 805, 799, 14, 4],
    [739, 780, 804, 780, 10], [725, 759, 742, 781, 13],
    [689, 820, 787, 823, 13], [674, 799, 691, 822, 14],
    [638, 860, 737, 864, 13], [624, 838, 640, 860, 14],
    [635, 847, 682, 811, 10, 4], [685, 807, 729, 770, 10, 4],
  ])
  links([[695, 821, 695, 861], [746, 782, 746, 825]])
  finish('Xiaoyuan 2')
  const media = at(596, 910, -.646)
  media.round(0, -25, 26, 0, 21, glass)
  for (let i = 0; i < 5; i++) media.round(0, -25, 27.3, 3.8 + 4.2*i, .82, pale)
  media(0, 0, 40, 60, 0, 22.5, brick)
  media(0, 0, 41, 61, 22.5, .75, white)
  media(0, 0, 37, 57, 23.25, .38, terrace)
  panels(media, 30, 36, 23.63)
  for (let i = 0; i < 5; i++) {
    media(0, 0, 40.54, 52, 1.25 + i*4.35, 2.72, glass)
    media(0, 30, 33, .73, 1.25 + i*4.35, 2.72, glass)
  }
  for (let i = -4; i <= 4; i++) media(0, 6*i, 41.3, 1.15, 1.2, 21, brick)
  for (const side of sides) {
    media(23*side, 8, 12, 15, 0, 14, brick)
    media(23*side, 8, 13, 16, 14, .62, white)
  }
  finish('Xiaoyuan 3')
  blocks([
    [482, 952, 500, 974, 15], [498, 966, 557, 966, 16],
    [431, 1001, 448, 1020, 15], [445, 1014, 535, 1014, 15],
    [367, 1046, 383, 1067, 14], [382, 1062, 473, 1062, 17],
    [375, 1053, 432, 1008, 10, 4], [440, 1004, 485, 962, 10, 4],
  ])
  links([[522, 969, 522, 1015], [461, 1018, 461, 1064]])
  finish('Xiaoyuan 4')
}

export function buildCentral(scene) {
  const site = construction(scene)
  northGate(site)
  const librarySite = new THREE.Group()
  librarySite.position.y = forecourtHeight
  scene.add(librarySite)
  library(construction(librarySite))
  administration(site)
  teaching(site)
  science(site)
  westernColleges(site)
}
