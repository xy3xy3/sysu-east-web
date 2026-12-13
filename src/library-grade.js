import * as T from 'three'

// Estimated from the oblique pass at 03:10-03:20 and the overhead pass
// at 06:48-08:00 in the 2021 flight. The sports road is the local datum.
export const forecourtHeight = 4.2
const west = 852, east = 1220, north = 560, south = 860
const {smoothstep, clamp} = T.MathUtils

// Straight running grade, eased at the transitions to the level pavements.
function ramp(value, start, end) {
  const t = clamp((value - start) / (end - start), 0, 1)
  const ease = .12
  if (t < ease) return t*t / (2*ease*(1-ease))
  if (t > 1-ease) return 1 - (1-t)**2 / (2*ease*(1-ease))
  return (t - ease/2) / (1-ease)
}

export function groundHeight(x, z) {
  if (x <= west || x >= east || z <= north || z >= south) return 0
  const plaza = forecourtHeight * ramp(z, 563, 687) * (1 - ramp(z, 731, 833))
  const eastEdge = 1014 + 46*smoothstep(z, 665, 712)
  const terrace = plaza * ramp(x, 858, 874) * (1 - smoothstep(x, eastEdge-32, eastEdge))

  // The carriageway follows the eastern edge of the wooded knoll.
  const center = 1181 - .33*(z - 570)
  const road = 1.8 * smoothstep(z, 566, 665) * (1 - ramp(z, 676, 829))
  const verge = road * smoothstep(x, 1017, 1050) * (1 - smoothstep(x, center+8, center+25))
  const grove = smoothstep(x, 1016, 1058) * (1 - smoothstep(x, center-46, center-12))
  const hill = grove * smoothstep(z, 695, 747) * (1 - smoothstep(z, 753, 854))
  return terrace + verge + 5.5*hill
}

// Only this patch needs a dense mesh. Its boundary is level with the rest
// of the campus and the UVs continue the existing road and footpath atlas.
export function libraryTerrain(land, width, height) {
  land.holes.push(new T.Path([
    new T.Vector2(west,-north), new T.Vector2(east,-north),
    new T.Vector2(east,-south), new T.Vector2(west,-south),
  ]))
  const w = east-west, h = south-north
  const geometry = new T.PlaneGeometry(w,h,w/2,h/2)
  geometry.rotateX(-Math.PI/2).translate(west+w/2,0,north+h/2)
  const {position, uv} = geometry.attributes
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    position.setY(i,groundHeight(x,z))
    uv.setXY(i,x/width,1-z/height)
  }
  geometry.computeVertexNormals()
  return geometry
}

// The aerial follows the stepping stones from the stadium bend to public teaching.
const trail = new T.SplineCurve([
  [1050,700], [1066,720], [1047,758], [1064,788], [1043,818], [1050,847],
].map(([x,z]) => new T.Vector2(x,z)))
const trailSamples = trail.getSpacedPoints(85)

export function libraryPaths({ctx, fill, line, rect, tile, zebra}, box) {
  const sand = '#dfc3a2'
  tile(872, 832, 136, 12, 6)
  for (const x of [878,1002]) {
    rect(x-6,707,12,160,sand)
    for (let z=710;z<867;z+=8) {
      rect(x-6,z,12,.46,'#f4e2c5')
      rect(x-6,z+.54,12,.19,'#ad947f')
    }
    for (const sign of [-1,1]) {
      const edge=x+sign*6
      rect(edge-sign*.9-.27,707,.54,160,'#f6e5cf')
      for (let z=715;z<830;z+=2) {
        const pitch = -Math.atan2(groundHeight(edge,z+1)-groundHeight(edge,z-1),2)
        box(edge,.06,z,.32,.24,2.02,'#d4c3ac',0,pitch)
      }
    }
    zebra(x,874,Math.PI/2,12)
  }
  // Rear garden, paving joints and road markings visible from the 06:48 pass.
  rect(884,845,112,21,'#b5af93',6)
  rect(885,846,110,19,'#74954b',5)
  line('M1204 493 L1181 570 Q1162 638 1101 806 Q1084 874 995 874 H875',
    .34,'#fff4cb',[4.4,6.6])
  // The red courtyard meets the outside of the bend at the stadium.
  const court = new Path2D('M1133 751 L1207 775 L1193 816 H1111 Z')
  ctx.save()
  ctx.clip(court)
  fill(court,'#cd847a')
  for (let x=1040; x<=1260; x+=16) {
    line('M'+x+' 750 l62 68 M'+x+' 750 l-70 68',.35,'#e8b9a4')
  }
  for (const path of ['M1127 789 L1143 787 L1155 797 L1148 805 H1129 L1124 798Z',
    'M1162 773 L1176 776 L1184 785 L1178 792 L1161 786 L1157 779Z']) {
    fill(path,'#91a957')
    line(path,1.7,'#d4b59a')
  }
  ctx.restore()
  for (let i=0; i<trailSamples.length; i++) {
    const {x,y:z} = trailSamples[i]
    const tangent = trail.getTangentAt(i/(trailSamples.length-1))
    box(x,-.04,z,2.3,.29,1.23,'#c4b698',Math.atan2(tangent.x,tangent.y))
  }
}

export function onTrail(x,z) {
  if (x<1038 || x>1072 || z<697 || z>850) return false
  return trailSamples.some(p => Math.hypot(x-p.x,z-p.y)<4.5)
}
