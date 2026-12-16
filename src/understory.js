import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Vector3 } from 'three'
import { groupVegetation } from './vegetation.js'

const turn = Math.PI * 2
const tileSize = 86
const coverLimit = [22, 60]
const perimeter = Array.from({length:8},(_,i)=>[Math.cos(i*turn/8),Math.sin(i*turn/8)])

function randomFrom(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

// Bent ribbons for grass, cupped broad leaves with a raised midrib for shrubs.
// Both are opaque, double-sided Lambert meshes, not overlapping billboards.
function plantGeometry(grass) {
  const positions = [], colors = [], indices = []
  const rnd = randomFrom(grass ? 47921 : 537699)
  function leaf(x, y, z, a, long, rise, width, cup, tone) {
    const i = positions.length / 3
    const ca = Math.cos(a), sa = Math.sin(a)
    function vertex(f, w, h, shade) {
      positions.push(x + f * long * ca - w * width * sa,
        y + h * rise - Math.abs(w) * cup, z + f * long * sa + w * width * ca)
      colors.push(shade * 1.015, shade, shade * .916)
    }
    vertex(0, 0, 0, tone * .69)
    vertex(.38, 1, .68, tone)
    vertex(.38, -1, .68, tone * .94)
    vertex(.56, 0, .94, tone * 1.1)
    vertex(1, 0, grass ? .82 : .74, tone * 1.08)
    indices.push(i,i+1,i+3, i,i+3,i+2, i+1,i+4,i+3, i+2,i+3,i+4)
  }
  if (grass) {
    for (let i = 0; i < 18; i++) {
      const a = i * 2.399963 + rnd() * .39, r = .045 + rnd() * .18
      leaf(Math.cos(a)*r, -.50, Math.sin(a)*r, a, .11 + rnd()*.30, .42 + rnd()*.63,
        .013 + rnd()*.022, .023, .72 + rnd() * .20)
    }
  } else {
    // Tight inner leaves suggest a dense hedge while splayed, lighter outer
    // leaves break up the silhouette. The envelope matches the old shrub.
    for (let i = 0; i < 39; i++) {
      const a = i * 2.399963 + rnd() * .44
      const ring = i < 13 ? 0 : i < 28 ? 1 : 2
      const r = [.12,.10,.04][ring] + rnd()*.049
      const y = [-.48,-.26,-.079][ring] + rnd()*.11
      const len = [.26,.28,.20][ring] + rnd()*.078
      leaf(Math.cos(a)*r, y, Math.sin(a)*r, a, len, [.36,.43,.50][ring]+rnd()*.07,
        .067 + rnd()*.061, .068, [.68,.83,.91][ring]+rnd()*.11)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions,3))
  geo.setAttribute('color', new Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

export const createUnderstoryGeometries = () => [plantGeometry(false), plantGeometry(true)]

export function groundcoverLayout(trunks, floor, isGreen) {
  const rng = randomFrom(6099777), plots = [[],[]], assigned = [new Map(),new Map()]
  const tints = [
    [0x608045,0x6b864a,0x718749,0x547641,0x839650,0x45683c],
    [0x8fa661,0x809a52,0x7a954c,0x91a763,0x82975a,0x739053],
  ]
  function patch(x,z,kind) {
    const id = Math.floor(x/tileSize) + ':' + Math.floor(z/tileSize)
    const count = assigned[kind].get(id) || 0
    if (count >= coverLimit[kind] || !isGreen(x,z)) return
    const sx = kind ? .35+rng()*.72 : .70+rng()*1.45
    const sy = kind ? .15+rng()*.37 : .36+rng()*.73
    const sz = sx * (.72+rng()*.48)
    const radius = .55*Math.max(sx,sz)+.10
    // Sample the edges as well as the centre, so blades never overhang a
    // mapped walkway or protrude through a retaining curb.
    if (!perimeter.every(([u,v])=>isGreen(x+radius*u,z+radius*v))) return
    const palette = tints[kind]
    plots[kind].push([x,floor(x,z)+sy*.48-.022,z,sx,sy,sz,rng()*turn,
      palette[Math.floor(rng()*palette.length)]])
    assigned[kind].set(id,count+1)
  }
  for (const [x,,z] of trunks) {
    if (rng() < .34) {
      const a = rng()*turn, r = 1.22+rng()*2.64
      const px=x+r*Math.cos(a),pz=z+r*Math.sin(a)
      patch(px,pz,0)
      if (rng()<.46) patch(px+.74*Math.cos(a+1.28),pz+.74*Math.sin(a+1.28),0)
    }
    if (rng() < .64) {
      const a = rng()*turn, r = .83+rng()*2.47
      const count = 2+(rng()*4|0)
      for (let k=0;k<count;k++) {
        const a2 = a+(rng()-.5)*1.13, r2 = r+(rng()-.5)*1.42
        patch(x+r2*Math.cos(a2),z+r2*Math.sin(a2),1)
      }
    }
  }
  // Sparse grasses on open lawns. The photographed forecourts are not
  // uniformly weedy; leave pronounced stretches of short grass and paving.
  for (let z=160;z<1880;z+=9) for (let x=380;x<1345;x+=9) {
    const px=x+rng()*8,pz=z+rng()*8
    if (Math.sin(px*.034+pz*.022)*Math.cos(pz*.023-px*.011) < -.12 || rng() > .32) continue
    patch(px,pz,1)
    if (rng()<.23) patch(px+.55+rng()*.72,pz-.45+rng()*.63,1)
  }
  return plots
}

// Some deliberately shaped shrubs around the gate, statue and Library are
// part of the existing collision map. Keep the old mesh and matrices in the
// scene; only swap what is drawn, never what campus-motion uses.
export function detailedHedges(scene, geometry, material) {
  const pairs=[]
  scene.traverse(object => {
    if (object.isInstancedMesh && object.instanceColor && object.geometry.type==='IcosahedronGeometry') {
      const detailed = new InstancedMesh(geometry,material,object.count)
      detailed.instanceMatrix=object.instanceMatrix
      detailed.instanceColor=object.instanceColor
      detailed.name='Detailed hedge: '+object.name
      detailed.receiveShadow=object.receiveShadow
      detailed.castShadow=object.castShadow
      detailed.visible=false
      detailed.computeBoundingSphere()
      pairs.push({original:object,detailed})
    }
  })
  for (const {original,detailed} of pairs) original.parent.add(detailed)
  scene.updateMatrixWorld(true)
  return pairs
}

export function installGroundcover(scene, trunks, floor, isGreen, material, drawInstances, compact) {
  const geos = createUnderstoryGeometries(), pairs = detailedHedges(scene,geos[0],material)
  const field = groundcoverLayout(trunks,floor,isGreen).map((items,kind)=>
    [...groupVegetation(items,tileSize)].map(tile=>{
      const mesh=drawInstances(scene,geos[kind],material,tile.items,false)
      mesh.name=kind?'Campus grasses':'Campus understory'
      mesh.userData.skipCampusReflection=true
      mesh.visible=false
      return {x:tile.x,z:tile.z,mesh,distance:Infinity}
    }))
  const near = new Vector3(), last = new Vector3(Infinity,0,0)
  let mode, altitudeBand
  return function updatePlants(camera, roaming, lowQuality) {
    const altitude=Math.max(0,camera.position.y-floor(camera.position.x,camera.position.z))
    const nextMode=(roaming?1:0)+(lowQuality?2:0)
    const band=altitude>68?2:altitude>31?1:0
    // Turning in place needs no new list: Three still frustum-culls all
    // enabled batches after the camera rotates.
    if(nextMode===mode && band===altitudeBand && last.distanceToSquared(camera.position)<16) return
    mode=nextMode
    altitudeBand=band
    last.copy(camera.position)
    for (const {original,detailed} of pairs) {
      near.copy(detailed.boundingSphere.center).applyMatrix4(detailed.matrixWorld)
      const radius=detailed.boundingSphere.radius
      const distance=camera.position.distanceTo(near)-radius
      const useDetail=distance<(lowQuality?67:compact?130:182)+(detailed.visible?12:0)
      original.visible=!useDetail
      detailed.visible=useDetail
    }
    field.forEach((tiles,kind)=>{
      const available=[]
      const range = kind ? lowQuality ? 40 : compact ? 61 : 78 : lowQuality ? 62 : compact ? 99 : 130
      const quota = kind ? lowQuality ? 3 : compact ? 5 : 7 : lowQuality ? 4 : compact ? 7 : 9
      const high = kind ? 31 : 68
      for (const tile of tiles) {
        tile.mesh.visible=false
        if (altitude>high) continue
        const x=Math.abs(camera.position.x-tile.x), z=Math.abs(camera.position.z-tile.z)
        if (Math.hypot(Math.max(0,x-tileSize/2),Math.max(0,z-tileSize/2),roaming?0:altitude) > range) continue
        tile.distance=x*x+z*z
        available.push(tile)
      }
      available.sort((a,b)=>a.distance-b.distance)
      for(let i=0;i<Math.min(quota,available.length);i++) available[i].mesh.visible=true
    })
  }
}
