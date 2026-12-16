import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

function roofTexture() {
  const size=256, data=new Uint8Array(size*size*4)
  let seed=7214
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  // Periodic filtered noise models broad damp patches and fine aggregate.
  // Colour, variable concrete and membrane seams are all baked together.
  function noise(side) {
    const values=Array.from({length:side*side},random)
    return (x,z)=>{
      x=x*side/size
      z=z*side/size
      const a=Math.floor(x), b=Math.floor(z)
      const u=x-a, v=z-b
      const s=u*u*(3-2*u), t=v*v*(3-2*v)
      const at=(i,j)=>values[(i%side)+(j%side)*side]
      return T.MathUtils.lerp(T.MathUtils.lerp(at(a,b),at(a+1,b),s),
        T.MathUtils.lerp(at(a,b+1),at(a+1,b+1),s),t)
    }
  }
  const moss=noise(5), patches=noise(13), chips=noise(43)
  for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
    const k=4*(x+z*size)
    const run=moss(x,z), patch=patches(x,z)
    const seamX=x%64===0?3.8:0
    const seamZ=(z+((x>>6)%2)*32)%64===0?3.2:0
    const stain=T.MathUtils.smoothstep(run,.60,.86)
    const grey=177+(run-.5)*13+(patch-.5)*17+(chips(x,z)-.5)*10
      +(random()-.5)*6-seamX-seamZ-21*stain
    data[k]=grey+3
    data[k+1]=grey+1+stain*1.8
    data[k+2]=grey-4
    data[k+3]=255
  }
  const map=new T.DataTexture(data,size,size,T.RGBAFormat)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=2
  map.needsUpdate=true
  return map
}

// A district's flat decks are merged once; the immutable base geometry and
// walk/blocker code remain unchanged. Nothing from the reference video is used
// as a texture, and roof plant placements are intentionally not claimed exact.
export function createRoofFinishes(scene) {
  const pieces=[]
  let material
  function deck(frame,x,z,base,w,d,variation=0) {
    // One four-by-four grid supplies a short baked contact shade against the
    // perimeter. The existing roof base itself remains under this skin.
    const geometry=new T.PlaneGeometry(w,d,3,3).rotateX(-Math.PI/2)
    const position=geometry.getAttribute('position'), uv=geometry.getAttribute('uv')
    const colors = new Float32Array(position.count*3)
    const xs=[-w/2,-w/2+.51,w/2-.51,w/2], zs=[-d/2,-d/2+.47,d/2-.47,d/2]
    for(let i=0;i<position.count;i++) {
      const col=i%4,row=Math.floor(i/4)
      const xx=xs[col],zz=zs[row]
      position.setXYZ(i,x+xx,base+.017,z+zz)
      uv.setXY(i,(x+xx)/25.6+variation*.37,(z+zz)/25.6+variation*.59)
      const edge=col===0 || col===3 || row===0 || row===3
      const tone=(edge?.84:1)*(.955+.045*Math.cos(variation*4.38))
      colors.set([tone,tone,tone],i*3)
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    pieces.push(geometry.applyMatrix4(frame))
  }
  function flush(name) {
    if(!pieces.length) return
    material??=new T.MeshLambertMaterial({map:roofTexture(),vertexColors:true})
    const batch=new T.Mesh(mergeGeometries(pieces),material)
    batch.name='Concrete roofs: '+name
    batch.receiveShadow=true
    scene.add(batch)
    for(const p of pieces) p.dispose()
    pieces.length=0
  }
  return {deck,flush}
}

// Meter-scale generic maintenance fittings based on the observed roof types.
// Submit them to the existing district box batch rather than creating meshes.
export function roofFittings(box, length, side, y, variation) {
  const z=side*9, coping=0xcec7bb, slab=0xaeaaa0, pale=0xd2cfc5, grille=0x696e68
  const half=(length-1)/2
  // Low perimeter wall + cap. The outer edge already has a wall in the hall.
  box(0,side*13.8,length,.68,y+.30,.095,coping)
  box(0,side*4.52,length-1,.32,y,.32,coping)
  for (const end of [-1,1]) box(end*(half-.15),z,.33,9.1,y,.33,coping)
  const centre=variation%2?length*.17:length*.23
  const offset=side===1?1:-1
  for(let i=0;i<2;i++) {
    const x=offset*(centre-2.25*i-1.45), zz=z+side*.65
    box(x,zz,1.53,1.45,y,.15,slab)
    box(x,zz,1.27,1.17,y+.15,.57,pale)
    box(x,zz+.594,1.05,.027,y+.22,.38,grille)
    for(let slot=0;slot<2;slot++) box(x,zz+.614,1.05,.04,y+.33+slot*.12,.035,slab)
    box(x,zz,1.35,1.25,y+.72,.085,coping)
  }
  // A low galvanized service duct, cable tray, and four flush flashing plates.
  const x=-offset*(centre+3.9)
  box(x,z,.53,3.55,y,.16,slab)
  box(x,z,.37,3.45,y+.16,.34,0xa4aaab)
  box(x,z-side*1.72,.67,.48,y+.12,.47,0xb7b9b2)
  if (variation%3!==1) {
    box(x+1.9,z,1.95,1.6,y,.16,slab)
    box(x+1.9,z,1.68,1.33,y+.16,.17,grille)
  }
}
