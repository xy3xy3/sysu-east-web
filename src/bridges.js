import * as THREE from 'three'

const road = '#828b91'
const paving = '#e8d1b6'
const stone = '#d6cebc'
const rail = '#eae8da'
const marking = '#fff6df'
const pier = '#a29d8d'
const curve = points => new THREE.SplineCurve(points.map(p => new THREE.Vector2(...p)))

// Distances along each span use the same plan coordinates as the road texture.
// Subdivide only the bends and ramps. The top, fascia and railing all follow
// the same centreline, so even the narrow paths stay level across their width.
function crossing(box, points, width, options = {}) {
  const { vehicle, promenade, shoulder, inner, omitStart, omitEnd, rise = 0.46 } = options
  const path = curve(points)
  const length = path.getLength()
  const half = width * 0.5
  const ramp = Math.min(7, length / 5)
  const begin = omitStart ? 0 : ramp
  const end = omitEnd ? length : length - ramp
  function grade(s) {
    return 0.015 + rise * Math.min(1, omitStart ? 1 : s / ramp, omitEnd ? 1 : (length - s) / ramp)
  }
  function sample(s, offset = 0) {
    const t = s / length
    const p = path.getPointAt(t)
    const dir = path.getTangentAt(t)
    return [p.x + dir.y * offset, p.y - dir.x * offset, Math.atan2(dir.x, dir.y)]
  }
  function detail(s, lateral, y, w, h, d, shade, yaw = 0) {
    const [x, z, angle] = sample(s, lateral)
    box(x, grade(s) + y, z, w, h, d, shade, angle + yaw)
  }
  function strip(lateral, y, w, h, shade, start = 0, stop = length) {
    const joints = [start]
    if (start < begin && begin < stop) joints.push(begin)
    if (points.length > 2) {
      for (let s = Math.max(begin, start) + 3.5; s < Math.min(end, stop); s += 3.5) joints.push(s)
    }
    if (start < end && end < stop) joints.push(end)
    joints.push(stop)
    for (let i = 1; i < joints.length; i++) {
      const a = joints[i - 1], b = joints[i]
      const [x1, z1] = sample(a, lateral), [x2, z2] = sample(b, lateral)
      const dy = grade(b) - grade(a)
      const distance = Math.hypot(x2 - x1, z2 - z1)
      const overlap = points.length > 2 ? w * 0.04 : 0.01
      box((x1 + x2) / 2, (grade(a) + grade(b)) / 2 + y, (z1 + z2) / 2,
        w, h, Math.hypot(dy, distance) + overlap, shade, Math.atan2(x2 - x1, z2 - z1),
        -Math.atan2(dy, distance))
    }
  }

  strip(0, -0.29, width, 0.58, vehicle ? road : paving)
  strip(0, -0.62, width * 0.92, 0.2, '#938d80')
  for (const sign of [-1, 1]) {
    const outside = shoulder === sign
    const edge = (half - 0.2) * sign
    const last = omitEnd && sign === -1 ? length - 6.1 : length
    const sidewalk = vehicle ? shoulder ? (outside ? 3.9 : 0.32) : 1.6 : 0.54
    const curb = (half - sidewalk) * sign
    strip(edge, -0.26, 0.5, 0.52, stone)
    strip(edge, -0.04, 0.56, 0.09, '#faf0d7')
    strip(curb, 0.08, 0.27, 0.16, rail, 0, last)
    if (vehicle) {
      strip((half - sidewalk / 2) * sign, 0.06, sidewalk, 0.12, '#c38873')
      strip(curb - sign * 0.39, 0.02, 0.15, 0.04, marking)
    }
    if (shoulder && !outside) continue
    const height = vehicle ? 1.28 : 1.14
    strip(edge, 0.2, 0.32, 0.34, stone, 0, last)
    strip(edge, height, 0.13, 0.13, rail, 0, last)
    strip(edge, height - 0.36, 0.09, 0.07, rail, 0, last)
    for (let s = 0.24; s < last; s += 0.88) {
      detail(s, edge, height * 0.52, 0.085, height, 0.085, '#d8d6c9')
    }
    for (let s = 0.25; s < last; s += 4.4) {
      detail(s, edge, height * 0.53, 0.18, height + 0.09, 0.2, rail)
    }
    if (outside) {
      // Alternating sections of foliage along the red brick paths at the gate.
      for (let s = begin + 3; s < end - 3; s += 11.5) {
        detail(s, edge - sign * 0.68, 0.46, 1.46, 0.74, 9.1, '#e6d8bb')
        detail(s, edge - sign * 0.68, 0.93, 1.21, 0.4, 8.76, '#687a39')
        detail(s, edge - sign * 0.68, 1.13, 1.17, 0.37, 5.55, '#7a4957')
      }
    } else if (!vehicle) {
      strip(edge - sign * 0.22, 0.37, 0.42, 0.27, '#668744', 1, last - 1)
      for (let s = 2; s < last - 1; s += 2.7) {
        detail(s, edge - sign * 0.22, 0.5, 0.44, 0.22, 1.8, '#81994e')
      }
    }
  }
  if (vehicle) {
    const mid = shoulder ? -1.75 * shoulder : 0
    for (let s = begin + 2; s < end - 1; s += 8) detail(s, mid, 0.02, 0.21, 0.035, 3.2, marking)
    if (shoulder) {
      for (const dir of [-1, 1]) {
        const side = mid + dir * 2.9
        const s = dir < 0 ? begin + 5 : end - 5
        detail(s, side, 0.02, 0.28, 0.04, 4.2, marking)
        for (const tilt of [-1, 1]) {
          detail(s + dir * 1.43, side + tilt * 0.4, 0.03, 0.29, 0.04, 1.62, marking, -tilt * dir * 0.53)
        }
      }
    }
  } else {
    const gap = promenade ? 9 : 4.7
    for (let s = begin + 1; s < end; s += gap) {
      detail(s, 0, 0.017, width - 1, 0.028, promenade ? 0.43 : 0.1, '#f4e8d4')
    }
  }

  // Piers and caps sit below the slab, extending below the water surface.
  const columns = Math.max(1, Math.round(width / 5.8))
  const spans = Math.max(2, Math.round((end - begin) / (inner ? 16 : 21)))
  for (let i = 0; i <= spans; i++) {
    const s = begin + (end - begin) * i / spans
    detail(s, 0, -0.83, width - 0.58, 0.34, 1.74, '#c4bca9')
    for (let k = 0; k < columns; k++) {
      const side = (k - (columns - 1) / 2) * width / columns
      detail(s, side, -1.12, 1.67, 0.47, 1.42, pier)
      detail(s, side, -2.63, 1.01, 3.19, 1.09, '#958f83')
    }
  }
}

export function buildBridges(box) {
  const drive = { vehicle: true }
  crossing(box, [[903.4, 294], [903.4, 381]], 16.3, { vehicle: true, shoulder: -1 })
  crossing(box, [[974.6, 294], [974.6, 377]], 16.3, { vehicle: true, shoulder: 1 })
  crossing(box, [[1234, 386], [1214, 452]], 14.7, drive)
  crossing(box, [[588, 501], [635, 494], [677, 487]], 16.8, drive)
  crossing(box, [[812, 417], [831, 410], [850, 403], [865, 399]], 16.6, drive)
  crossing(box, [[420, 1282], [476, 1334]], 11.5, drive)
  crossing(box, [[311, 1082], [356, 1040]], 12.6, drive)
  crossing(box, [[508, 802], [571, 885]], 26, { promenade: true })
  crossing(box, [[730, 601], [803, 534]], 12.5, { promenade: true })

  // Two arms skirt the opening in the library forecourt, then meet on land.
  crossing(box, [[737, 735], [790, 694]], 23, { promenade: true, omitEnd: true, rise: 0.44 })
  for (const z of [686, 702]) {
    crossing(box, [[787, z], [857, z]], 8.3, { omitStart: true, inner: true })
  }
  box(791, 0.157, 694, 16.5, 0.58, 23.6, paving)
  box(842, 0.16, 694, 29, 0.58, 9, paving)
  for (const x of [831, 839, 847]) {
    box(x, 0.62, 694, 6, 0.4, 7.2, stone)
    box(x, 0.83, 694, 5.6, 0.23, 6.8, '#799849')
  }
  // Crossings of the straight reach between Ying Garden and Xiao Garden.
  for (const [x, z, finish] of [
    [359, 962, 54], [421, 921, 47], [469, 889, 45],
    [587, 765, 52], [646, 722, 55], [702, 681, 57],
  ]) crossing(box, [[x, z], [x + finish * 0.72, z + finish]], 5.5)
}
