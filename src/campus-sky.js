import { CubeTexture, LinearFilter, SRGBColorSpace } from 'three'

export const CAMPUS_HAZE = 0xd0dfe7

const FACE = 256
const clamp = x => Math.max(0, Math.min(1, x))
const mix = (a, b, w) => a + (b - a) * w
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function cell(x, y) {
  let k = Math.imul(x, 0x165667b1) ^ Math.imul(y, 0x27d4eb2d)
  k = Math.imul(k ^ (k >>> 15), 0x85ebca77)
  return ((k ^ (k >>> 13)) >>> 0) / 4294967295
}

function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y)
  const a = x - i, b = y - j
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  return mix(mix(cell(i, j), cell(i + 1, j), u), mix(cell(i, j + 1), cell(i + 1, j + 1), u), v)
}

function cloud(x, z) {
  // Broad, irregular banks with soft, fine edges instead of repeated ellipse sprites.
  const warp = noise(x * 0.56 + 21.1, z * 0.54 - 17.4) - 0.5
  x += warp * 1.28
  z -= warp * 0.94
  return 0.55 * noise(x, z) + 0.28 * noise(x * 2.21 + 3.9, z * 2.37 + 11.6)
    + 0.12 * noise(x * 4.73 - 9.2, z * 4.93 + 7.5)
    + 0.05 * noise(x * 10.1, z * 10.4)
}

const horizon = [209, 224, 232]
const zenith = [140, 187, 226]
const below = [205, 220, 229]
const ridges = [
  {phase: 1.16, base: 0.020, volume: 0.061, color: [193, 209, 223]},
  {phase: -0.71, base: 0.010, volume: 0.044, color: [177, 194, 207]},
  {phase: 2.04, base: 0.003, volume: 0.026, color: [169, 187, 201]},
]

function paint(data, index, x, y, z) {
  const blue = smooth(0.001, 0.91, Math.max(0, y)) ** 0.55
  const low = smooth(-0.005, -0.18, y)
  // A little warm scatter in the same direction as the existing west-set sun.
  const sun = smooth(0.30, 0.93, x * -0.674 + y * 0.500 + z * -0.540)
  let r = mix(mix(horizon[0], zenith[0], blue), below[0], low) + 10 * sun
  let g = mix(mix(horizon[1], zenith[1], blue), below[1], low) + 4 * sun
  let b = mix(mix(horizon[2], zenith[2], blue), below[2], low)

  if (y > 0.015) {
    const xz = 2.6 / (y + 0.32)
    const u = x * xz + 5.4, v = z * xz * 1.26 - 2.1
    const cover = cloud(u, v)
    const opacity = smooth(0.474, 0.622, cover) * smooth(0.026, 0.20, y)
    const core = smooth(0.49, 0.68, cover + 0.032 * sun)
    r = mix(r, mix(223, 252, core), opacity * 0.92)
    g = mix(g, mix(230, 252, core), opacity * 0.93)
    b = mix(b, mix(239, 254, core), opacity * 0.94)
  }

  if (y < 0.086 && y > -0.10) {
    // These are atmospheric silhouettes, not elevation data. Give the north
    // bank and east skyline more depth without making mountains ring the island.
    const bearing = Math.atan2(z, x)
    const arc = Math.cos(bearing + 1.05)
    const shoulder = 0.27 + 0.73 * smooth(-0.22, 0.94, arc)
    const baseFade = smooth(-0.018, 0.026, y)
    for (const { phase, base, volume, color } of ridges) {
      const t = bearing + phase
      const swells = 0.51 + 0.23 * Math.sin(5 * t) + 0.137 * Math.sin(8 * t + 0.7)
        + 0.072 * Math.sin(13 * t - 0.5) + 0.026 * Math.sin(24 * t)
      const edge = base + volume * swells * shoulder
      const silhouette = 0.72 * baseFade * smooth(edge + 0.0035, edge - 0.0048, y)
      r = mix(r, color[0], silhouette)
      g = mix(g, color[1], silhouette)
      b = mix(b, color[2], silhouette)
    }
  }
  data[index] = r
  data[index + 1] = g
  data[index + 2] = b
  data[index + 3] = 255
}

/**
 * Once per viewer, assign the returned cube texture to scene.background.
 * It adds no objects or lights to the world and has no per-frame updates.
 * For low buildings and distant geometry, CAMPUS_HAZE is a matching fog color.
 */
export function createCampusSky() {
  // Cube face order +X/-X/+Y/-Y/+Z/-Z. Static CubeTexture backgrounds
  // follow Three's cubemap x inversion; pass already-unflipped world axes here.
  const directions = [
    [-1, 0, 0, 0, 0,-1, 0,-1, 0], [1, 0, 0, 0, 0, 1, 0,-1, 0],
    [ 0, 1, 0,-1, 0, 0, 0, 0, 1], [0,-1, 0,-1, 0, 0, 0, 0,-1],
    [ 0, 0, 1,-1, 0, 0, 0,-1, 0], [0, 0,-1, 1, 0, 0, 0,-1, 0],
  ]
  const tiles = directions.map(([cx,cy,cz, ux,uy,uz, vx,vy,vz]) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = FACE
    const ctx = canvas.getContext('2d', { alpha: false })
    const image = ctx.createImageData(FACE, FACE)
    for (let row = 0; row < FACE; row++) {
      const v = (row + 0.5) * 2 / FACE - 1
      for (let col = 0; col < FACE; col++) {
        const u = (col + 0.5) * 2 / FACE - 1
        const inv = 1 / Math.sqrt(1 + u*u + v*v)
        paint(image.data, (row * FACE + col) * 4, (cx + ux*u + vx*v) * inv,
          (cy + uy*u + vy*v) * inv, (cz + uz*u + vz*v) * inv)
      }
    }
    ctx.putImageData(image, 0, 0)
    return canvas
  })
  const sky = new CubeTexture(tiles)
  sky.name = 'East campus daylight'
  sky.colorSpace = SRGBColorSpace
  sky.generateMipmaps = false
  sky.minFilter = sky.magFilter = LinearFilter
  sky.needsUpdate = true
  return sky
}
