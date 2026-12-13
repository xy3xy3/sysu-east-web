// The 2021 flyover at 02:16 and the north view at 02:25 in the 985 tour
// show the same roof deck. Heights are estimates from the row of windows.
export function buildPool(box, solid, rectangle) {
  const deck = 4.6
  const stone = 0xf5f0e1, steel = 0x88989f, dark = 0x385061
  const basins = [
    { x: 726, level: deck - .18, tint: 0x6bd5ea, line: 0x3488ac },
    { x: 761, level: deck - 1.9, tint: 0x5aabc8, line: 0x32698c },
  ]
  const holes = basins.map(({x}) => rectangle(x - 15, 931, 30, 56))

  // One continuous slab with open wells, above the brick changing rooms.
  solid(rectangle(694, 925, 88, 68), deck - .5, 0xb6654a, 0xb1d5db, holes)
  solid(rectangle(693, 924, 90, 70), .5, 0xe1d8c8, stone, holes, deck - .5)
  for (const sign of [-1, 1]) {
    const z = 959 + sign * 34
    box(738, z, 88, .3, 0, .47, 0x9e9388)
    for (let j = 0; j < 14; j++) {
      const x = 699 + j * 6
      const door = j === 1 || j === 7
      const sill = door ? .08 : 1.34
      box(x, z, 4.1, .25, sill, 3.28 - sill, dark)
      box(x, z + sign * .15, 3.86, .09, sill + .16, 3 - sill, 0x527280)
      box(x, z + sign * .23, .16, .1, sill, 3.28 - sill, steel)
      box(x, z, 4.45, .79, 3.25, .21, stone)
      if (door) box(x, z + sign * .88, 5.6, 2.3, 3.49, .21, stone)
    }
    const x = 738 + sign * 44
    for (let j = 0; j < 11; j++) {
      box(x, 929 + j * 6, .26, 3.65, 1.64, 1.5, dark)
      box(x, 929 + j * 6, .66, 4, 1.5, .17, stone)
    }
  }

  // White coping and blue lining continue down to each different water level.
  for (const { x, level, tint, line } of basins) {
    box(x, 959, 30, 56, 0, level, tint)
    for (const sign of [-1, 1]) {
      const side = x + sign * 15
      const end = 959 + sign * 28
      box(side, 959, .2, 56, level, deck - level, 0xafd5de)
      box(x, end, 30, .2, level, deck - level, 0xafd5de)
      box(side + sign * .24, 959, .75, 56, deck, .11, 0xfaffff)
      box(x, end + sign * .24, 31.22, .75, deck, .11, 0xfaffff)
      box(side + sign * .8, 959, .22, 57.8, deck, .04, steel)
      box(x, end + sign * .8, 31.4, .22, deck, .04, steel)
    }
    for (let lane = 0; lane < 10; lane++) {
      const cx = x - 13.5 + lane * 3
      box(cx, 959, .26, 51.6, level, .032, line)
      for (const sign of [-1, 1]) {
        box(cx, 959 + sign * 25.8, 1.45, .27, level, .034, line)
        box(cx, 959 + sign * 28.55, .42, .45, deck, .5, steel)
        box(cx, 959 + sign * 28.55, .84, .81, deck + .5, .14, 0x498fa9)
      }
    }
  }

  // Perimeter handrails and the stair along the west side.
  for (const x of [693.3, 782.7]) {
    const sections = x < 700 ? [[924.5, 928.5], [931.1, 993.5]] : [[924.5, 993.5]]
    for (const [a, b] of sections) {
      const count = Math.ceil((b - a) / 3)
      for (let i = 0; i <= count; i++) box(x, a + i * (b - a) / count, .12, .12, deck, 1.25, steel)
      for (const y of [.57, 1.16]) box(x, (a + b) * .5, .1, b - a, deck + y, .09, steel)
    }
  }
  for (const z of [924.5, 993.5]) {
    for (let i = 0; i <= 29; i++) box(694.5 + i * 3, z, .12, .12, deck, 1.25, steel)
    for (const y of [.57, 1.16]) box(738, z, 89.4, .1, deck + y, .09, steel)
  }
  for (let i = 0; i < 24; i++) {
    const h = deck * (i + 1) / 24
    box(691.7, 940.5 - i * .4, 2.6, .405, 0, h, 0xd4cdc3)
    box(690.52, 940.5 - i * .4, .14, .4, h, 1, steel)
  }
  box(691.7, 929.82, 2.6, 2.57, 0, deck, stone)
  box(690.52, 929.82, .14, 2.57, deck, 1, steel)
  box(691.9, 928.53, 2.74, .14, deck, 1, steel)

  // West grandstand with five separate curved canopy bays and light strips.
  for (let i = 0; i < 9; i++) {
    box(704.2 - i * 1.05, 959, 1.06, 56, deck, .39 * (i + 1), 0xc7c9c2)
  }
  for (let j = 0; j <= 5; j++) {
    const z = 929 + j * 12
    for (const x of [694.6, 704]) box(x, z, .32, .32, deck, 7.3, steel)
    box(699.7, z, 13.6, .42, deck + 7.22, .4, steel)
    if (j === 5) break
    for (let i = -3; i <= 3; i++) {
      const h = 12.65 - .09 * i * i
      box(699.7, z + 6 + i * 1.63, 1.68, 13.6, h, .26, stone, Math.PI / 2, -.109 * i)
    }
    box(699.7, z + 12, .7, 13.55, 11.77, .26, 0xa1d7dd, Math.PI / 2)
  }
  for (const z of [934, 946.5, 959, 971.5, 984]) {
    box(743.5, z, .16, .16, deck, 7.1, steel)
    box(743.5, z, .44, 2.25, deck + 7.1, .58, dark)
    for (const dz of [-.74, 0, .74]) {
      box(743.21, z + dz, .18, .57, deck + 7.16, .44, stone)
      box(743.79, z + dz, .18, .57, deck + 7.16, .44, stone)
    }
  }
}
