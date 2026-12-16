import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const shell = 0xf6c24a, honey = 0xebac37, tips = 0x635433

export const FROG_LAUGH_DURATION = 3.2

// Profile traced in metres from the supplied side and front views. A single
// surface runs from the round belly into the head without a neck seam.
// height, half width, back, front
const profile = [
  [.425,.001,-.025,-.023], [.444,.139,-.142,.10], [.484,.242,-.226,.186],
  [.545,.306,-.281,.25], [.62,.349,-.312,.306], [.703,.366,-.324,.337],
  [.785,.367,-.325,.351], [.866,.354,-.311,.344], [.947,.331,-.289,.318],
  [1.027,.302,-.263,.274], [1.105,.267,-.235,.221], [1.175,.239,-.215,.173],
  [1.217,.217,-.204,.143], [1.257,.199,-.194,.133], [1.294,.194,-.183,.137],
  [1.323,.196,-.174,.152], [1.350,.201,-.167,.174], [1.377,.203,-.164,.195],
  [1.395,.201,-.162,.203], [1.419,.199,-.156,.198], [1.448,.193,-.148,.190],
  [1.472,.185,-.137,.181], [1.498,.173,-.121,.167], [1.524,.152,-.101,.150],
  [1.548,.125,-.075,.131], [1.570,.095,-.051,.108], [1.587,.055,-.023,.081],
  [1.597,.001,.022,.025],
]

// Concentrate the lip projection near the front instead of pushing the
// entire cheek out. The deeper throat and rounder crown read at profile
// without adding a separate muzzle shell or breaking the head/body surface.
function shellDepth(back,front,cos,y) {
  const muzzle=.050*smoothstep(y,1.325,1.395)*(1-smoothstep(y,1.409,1.476))
  return lerp(back,front-muzzle,(1+cos)*.5)+muzzle*Math.max(0,cos)**3.4
}

const mouthHeight=1.394, mouthSpread=.83
const mouthWidth=open=>.68+.28*smoothstep(open,.08,.86)
function mouthBoundary(u,open,lower) {
  const w=u/mouthWidth(open)
  if(Math.abs(w)>=1) return mouthHeight
  const arc=(1-w*w)**.432, middle=arc*(.63+.37*arc)
  return mouthHeight+(lower ? -.015-.173*open : -.010+.031*open)*middle
}

// Project a soft, continuous lip roll around the closed seam. Keep it
// separate from the broad muzzle profile, so eyes and cheeks do not move.
function lipDepth(u,y,open) {
  const axis=Math.abs(u)/mouthWidth(open)
  if (axis>=1.09 || y>=1.421 || y<=1.324) return 0
  const presence=(1-smoothstep(axis,.24,1.09))*(1-smoothstep(open,.04,.64))
  const upper=(y-mouthBoundary(u,open,false)-.002)/.018
  const lower=(y-mouthBoundary(u,open,true)+.006)/.021
  return presence*(.012*Math.exp(-upper*upper)+.011*Math.exp(-lower*lower))
}

function jawDepth(u,y,open,pitch) {
  const s=mouthWidth(open), axis=u/s
  if (Math.abs(axis)>=1 || !open) return 0
  const chin=y-mouthBoundary(u,open,true)
  const roll=.039*open*Math.max(0,1-axis*axis)*Math.exp(-(((chin+.022)/.042)**2))*
    (1-smoothstep(chin,0,.035))
  // A tucked upper neck separates the rounded underside of the jaw from
  // the breast when doubled over. This is one smooth shell, not a neck seam.
  const fold=smoothstep(pitch,.048,.192)*smoothstep(open,.21,.65)*
    (1-smoothstep(Math.abs(axis),.34,1))*smoothstep(y,1.096,1.154)
  const chinPad=.016*Math.exp(-(((chin+.027)/.038)**2))
  const throat=-.024*Math.exp(-(((chin+.083)/.038)**2))
  return roll+fold*(chinPad+throat)
}

// Body and head share a continuous surface. Splitting it at the lip row
// lets the upper and lower cheeks meet a recessed cavity at the same edge.
function frogBody(sharedSkin) {
  const sections = 52
  const torsoOnly = !!sharedSkin
  const upper = torsoOnly
    ? [1.16,1.159,1.151,1.135,1.117,1.075,1.02,.97,.92,.87,.82,.77,.72,.67,
      .62,.57,.53,.49,.465,.445,.431,.425]
    : [1.597,1.594,1.587,1.576,1.562,1.545,1.527,1.51,1.490,1.469,1.448,1.428,1.416,1.405,1.399,1.394]
  const lower = torsoOnly ? [] : [1.394,1.388,1.378,1.364,1.344,1.32,1.295,1.27,1.24,1.21,1.18,1.161,1.142,1.11,
    1.068,1.024,.978,.93,.88,.83,.78,.73,.68,.63,.58,.535,.49,.461,.442,.431,.425]
  const strip = sections + 1
  const skinSize = strip * (upper.length + lower.length)
  // Six concave cross-sections, including both edges but not the outer skin.
  const cavityRows = [0,.085,.22,.49,.7,.86,.965,1]
  const aperture = 12
  const width = 2*aperture+1
  const count = skinSize + (torsoOnly ? 0 : cavityRows.length*width)
  const pos = new Float32Array(count*3)
  const color = new Float32Array(count*3)
  const uv = new Float32Array(count*2)
  const indices = []
  const topEdge = strip*(upper.length-1), bottomEdge = strip*upper.length
  const lip = mouthHeight
  const forward = sections/2
  const edgeOf = i => (i-forward)/aperture
  const spare = .927
  const tongue = new T.Color(0x885352)
  const inner = new T.Color(0x200d10)
  const border = new T.Color(0x814c32)
  const base = new T.Color(0xedcca4), light = new T.Color(0xfffee9), tint = new T.Color()
  const angles=Array.from({length:strip},(_,i) => {
    const u=edgeOf(i), w=Math.abs(u), limit=mouthSpread
    return Math.sign(u)*(w<=1 ? limit*w : lerp(limit,Math.PI,(w-1)/(forward/aperture-1)))
  })
  const sin = angles.map(Math.sin), cos = angles.map(Math.cos)
  const sample = torsoOnly ? profile.filter(r => r[0]<1.117).concat([
    [1.117,.255,-.218,.183], [1.134,.224,-.207,.145],
    [1.151,.153,-.164,.065], [1.16,.001,-.072,-.070],
  ]) : profile
  const upperFractions = upper.map(y=>smoothstep(y,lip,1.45))
  const lowerFractions = lower.map(y=>smoothstep(y,1.08,lip))
  const surface = new T.Vector3(), profileAt = new T.Vector3()
  let eyePuff=0
  function boundary(i, open, side) {
    return mouthBoundary(edgeOf(i),open,side)
  }
  function pointAt(i,y,pitch,out=surface,open=0,lower=false,shapePitch=pitch) {
    sampleProfile(sample,y,profileAt)
    const u=edgeOf(i)
    const x=profileAt.x*sin[i]
    const orbital=cos[i]>.40 ? orbitalRise(x,y,eyePuff) : 0
    const z=shellDepth(profileAt.y,profileAt.z,cos[i],y)+lipDepth(u,y,open)+orbital
    out.set(x,y,z+(lower ? jawDepth(u,y,open,shapePitch) : 0))
    if (pitch) bendHead(out,pitch)
    return out
  }
  function skinVertex(k,i,y) {
    // Stable texture and body tint: the stationary bib is never stretched by the face.
    uv[2*k] = spare*(.5+angles[i]/(2*Math.PI))
    uv[2*k+1] = (y-.42)/1.142
    tint.copy(base).lerp(light,smoothstep(y,.43,1.34)).toArray(color,3*k)
  }
  function quad(a,b,c,d) { indices.push(a,b,d,b,c,d) }
  for (const [rings,offset] of [[upper,0],[lower,bottomEdge]]) {
    for (let r=0;r<rings.length;r++) for (let i=0;i<=sections;i++) {
      const k=offset+r*strip+i
      skinVertex(k,i,rings[r])
      if (r<rings.length-1 && i<sections) quad(k,k+strip,k+strip+1,k+1)
    }
  }
  if (!torsoOnly) {
    for (let i=0;i<sections;i++) {
      if (i<forward-aperture || i>=forward+aperture)
        quad(topEdge+i,bottomEdge+i,bottomEdge+i+1,topEdge+i+1)
    }
    for (let r=0;r<cavityRows.length;r++) for (let i=0;i<width;i++) {
      const k=skinSize+r*width+i, w=cavityRows[r], u=edgeOf(forward-aperture+i)
      uv[2*k]=.986
      uv[2*k+1]=.5
      tint.copy(inner)
      // Soft glint from the curved tongue stays inside the lower jaw.
      const bowl=(w-.85+.15*u*u)
      tint.lerp(tongue,.72*Math.exp(-(bowl*bowl/.008+u*u*1.65)))
      tint.lerp(border, .67*Math.exp(-Math.min(w,1-w)*16))
      tint.toArray(color,3*k)
      if (i<width-1 && r<cavityRows.length-1) quad(k,k+width,k+width+1,k+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('color',new T.BufferAttribute(color,3))
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.attributes.position.setUsage(T.DynamicDrawUsage)
  const topPoint=new T.Vector3(), bottomPoint=new T.Vector3()
  const seam=new T.Vector3()
  function sculpt(amount,pitch,eyelidVolume=0) {
    eyePuff=eyelidVolume
    for (let r=0;r<upper.length;r++) for (let i=0;i<=sections;i++) {
      const y=torsoOnly ? upper[r] : upper[r]+(boundary(i,amount,false)-lip)*(1-upperFractions[r])
      pointAt(i,y,pitch,surface,amount).toArray(pos,(r*strip+i)*3)
    }
    for (let r=0;r<lower.length;r++) for (let i=0;i<=sections;i++) {
      const y=lower[r]+(boundary(i,amount,true)-lip)*lowerFractions[r]
      pointAt(i,y,pitch,surface,amount,true).toArray(pos,(bottomEdge+r*strip+i)*3)
    }
    if (!torsoOnly) for (let i=0;i<width;i++) {
      const column=forward-aperture+i, u=edgeOf(column)
      const mouthU=u/mouthWidth(amount), middle=Math.sqrt(Math.max(0,1-mouthU*mouthU))
      pointAt(column,boundary(column,amount,false),0,topPoint,amount)
      pointAt(column,boundary(column,amount,true),0,bottomPoint,amount,true,pitch)
      for (let r=0;r<cavityRows.length;r++) {
        const t=cavityRows[r]
        surface.lerpVectors(topPoint,bottomPoint,t)
        const tongueRise=.036*amount*Math.exp(-((t-.8)**2/.013+u*u*5))
        surface.z -= (.003+.097*amount-tongueRise)*Math.sin(Math.PI*t)**.74*middle
        if (pitch) bendHead(surface,pitch)
        surface.toArray(pos,(skinSize+r*width+i)*3)
      }
    }
    g.computeVertexNormals()
    const n=g.attributes.normal
    for (let k=0;k<skinSize;k+=strip) {
      seam.fromBufferAttribute(n,k)
      seam.add(surface.fromBufferAttribute(n,k+sections)).normalize()
      n.setXYZ(k,seam.x,seam.y,seam.z)
      n.setXYZ(k+sections,seam.x,seam.y,seam.z)
    }
    // The coincident upper/lower cheek edges are one smooth surface outside
    // the aperture; cavity intentionally retains a different rim normal.
    if (!torsoOnly) for (let i=0;i<=sections;i++) if (Math.abs(edgeOf(i))>=mouthWidth(amount)) {
      seam.fromBufferAttribute(n,topEdge+i)
      seam.add(surface.fromBufferAttribute(n,bottomEdge+i)).normalize()
      n.setXYZ(topEdge+i,seam.x,seam.y,seam.z)
      n.setXYZ(bottomEdge+i,seam.x,seam.y,seam.z)
    }
    g.attributes.position.needsUpdate=true
  }
  sculpt(0,0)
  if (sharedSkin) return new T.Mesh(g,sharedSkin)
  const w=256, h=256, data=new Uint8Array(w*h*4)
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const y=.42+1.142*(j+.5)/h
    const t=Math.abs((i+.5)/(w*spare)-.5)*Math.PI*2/1.43
    const edge=Math.min(y-.60-.117*t**2.5,1.137-.319*t**2.2-y,1.002-t)
    const bib=smoothstep(edge,-.012,.015)
    const white=(i+.5)/w>.94
    data.set(white ? [255,255,255,255] : [247+8*bib,194+53*bib,67+157*bib,255],(j*w+i)*4)
  }
  const map=new T.DataTexture(data,w,h)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  // The UV chart corner used for the cavity has an inset; clamp its mip tail.
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.81}))
  g.attributes.normal.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  return {mesh,sculpt}
}

const pivotY=1.135, pivotZ=.027
function bendHead(v,pitch) {
  const a=pitch*smoothstep(v.y,1.075,1.35)
  if (!a) return v
  const y=v.y-pivotY, z=v.z-pivotZ, c=Math.cos(a), s=Math.sin(a)
  v.y=pivotY+y*c-z*s
  v.z=pivotZ+y*s+z*c
  return v
}

// Cubic across heights keeps a continuous soft silhouette instead of visible
// stack joints. The top and bottom use short cap segments and avoid overshoot.
function sampleProfile(rings,y,out) {
  let i=1
  while (i<rings.length-1 && rings[i][0]<y) i++
  const a=rings[i-1], b=rings[i], p=rings[Math.max(0,i-2)], n=rings[Math.min(rings.length-1,i+1)]
  const dy=b[0]-a[0], t=clamp((y-a[0])/dy,0,1)
  const cubic=(column) => {
    const d=(b[column]-a[column])/dy, m=(b[column]-p[column])/(b[0]-p[0]),
      q=(n[column]-a[column])/(n[0]-a[0])
    const tangent=v=>d*v>0 ? Math.sign(d)*Math.min(Math.abs(v),2.3*Math.abs(d)) : 0
    return lerp(a[column],b[column],t*t*(3-2*t))
      +dy*t*(1-t)*(tangent(m)*(1-t)-tangent(q)*t)
  }
  return out.set(cubic(1),cubic(2),cubic(3))
}

function solid(geometry,color) {
  const c = new T.Color(color)
  const colors = new Float32Array(geometry.attributes.position.count*3)
  for (let i=0;i<colors.length;i+=3) c.toArray(colors,i)
  geometry.deleteAttribute('uv')
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  return geometry
}

function oval(x,y,z,rx,ry,rz,color,angle=0) {
  return solid(new T.SphereGeometry(1,12,8).scale(rx,ry,rz).rotateY(angle).translate(x,y,z),color)
}

function faceDepth(x,y) {
  const {x:r,y:back,z:front}=sampleProfile(profile,y,new T.Vector3())
  return shellDepth(back,front,Math.sqrt(Math.max(0,1-(x/r)**2)),y)
}

const eyeX=.099, eyeY=1.471, eyeRadius=.0465
const eyeBulge=.021
const orbitalRadius=eyeRadius*1.44
function orbitalRise(x,y,puff=0) {
  if(y<eyeY-orbitalRadius*1.12 || y>eyeY+orbitalRadius*1.12) return 0
  const u=(Math.abs(x)-eyeX)/orbitalRadius, v=(y-eyeY)/orbitalRadius
  // A laugh pushes up the soft volume below the eye crease. Its outer
  // falloff stays continuous with the cheek instead of adding a lid patch.
  const rest=.011*Math.max(0,1-u*u-v*v)**2
  const lower=(v+.085)/(1+.065*puff)
  return rest+.0135*puff*Math.max(0,1-u*u-lower*lower)**2
}
function eyeShell(x,y) { return faceDepth(x,y)+orbitalRise(x,y) }
function eyeDome(r2) {
  return Math.max(0,1-r2)**1.12
}

// Round in front projection; the rim follows the cheek so the lens also
// reads as a small, convex eyeball rather than a decal in a side view.
function eyeLens(s) {
  const cx=s*eyeX, z0=eyeShell(cx,eyeY)
  const sections=24, rows=[.001,.35,.52,.57,.64,.81,.93,1]
  const palette=[0x080e0a,0x080e0a,0x0a140c,0x315236,0x6c9f65,0x81b575,0x819951,0x7d863f]
  const g=new T.PlaneGeometry(1,1,sections,rows.length-1)
  const p=g.attributes.position
  const colors=new Float32Array(p.count*3)
  const tint=new T.Color()
  for(let row=0;row<rows.length;row++) {
    const r=rows[rows.length-1-row]
    for(let i=0;i<=sections;i++) {
      const phase=-2*Math.PI*i/sections
      const x=cx+Math.cos(phase)*r*eyeRadius, y=eyeY+Math.sin(phase)*r*eyeRadius
      const z=Math.max(eyeShell(x,y)+.0017,faceDepth(x,y)+.0017+eyeBulge*eyeDome(r*r))
      const k=row*(sections+1)+i
      p.setXYZ(k,x-cx,y-eyeY,z-z0)
      tint.setHex(palette[rows.length-1-row])
      tint.multiplyScalar(1+.075*r*Math.sin(phase)).toArray(colors,3*k)
    }
  }
  g.deleteAttribute('uv')
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.computeVertexNormals()
  const dx=-.006, dy=.008, r2=(dx*dx+dy*dy)/(eyeRadius*eyeRadius)
  return [g, oval(dx,dy,faceDepth(cx+dx,eyeY+dy)-z0+.0014+eyeBulge*eyeDome(r2),
    .0035,.0032,.0018,0xfffae7)]
}

function eyelid(s,skin) {
  const cx=s*eyeX, outer=1.16, columns=24, levels=[0,.16,.38,.67,1]
  const stride=columns+1, sideLength=levels.length*stride
  const g=new T.BufferGeometry(), indices=[], vertexCount=sideLength*2+stride*3
  const p=new T.BufferAttribute(new Float32Array(vertexCount*3),3)
  const colors=new Float32Array(vertexCount*3)
  const flesh=new T.Color(0xf7c243).multiply(new T.Color(0xfffee9))
  const seam=new T.Color(0x321c11), tint=new T.Color()
  // Face-depth samples change once for all blinks, avoiding per-frame geometry
  // allocation. The shallow brim shares the head surface with the iris rim.
  const cuts=Array.from({length:stride},(_,i)=>{
    const u=outer*(-1+2*i/columns)
    return {
      u, x:cx+eyeRadius*u,
      edge:Math.sqrt(Math.max(0,outer*outer-u*u)),
      iris:Math.sqrt(Math.max(0,1-u*u)),
      depth:Array.from({length:25},(_,k)=>faceDepth(cx+eyeRadius*u,eyeY+eyeRadius*outer*(k/12-1))),
    }
  })
  // Positive-Z triangles for the two caps and an eyelid crease between them.
  for(let i=0;i<columns;i++) for(let j=0;j<levels.length-1;j++) {
    const a=j*stride+i, b=a+sideLength
    indices.push(a,a+1,a+stride,a+1,a+1+stride,a+stride)
    indices.push(b,b+stride,b+1,b+1,b+stride,b+1+stride)
  }
  const capsIndexCount=indices.length
  for(let i=0;i<columns;i++) for(let j=0;j<2;j++){
    const a=2*sideLength+j*stride+i
    indices.push(a,a+1,a+stride,a+1,a+1+stride,a+stride)
  }
  for(let i=0;i<stride;i++) for(let j=0;j<5;j++){
    const u=Math.abs(cuts[i].u)
    const c=flesh.clone().multiplyScalar(1+.010*(1-levels[j])*(1-u))
    c.toArray(colors,3*(j*stride+i))
    c.toArray(colors,3*(sideLength+j*stride+i))
  }
  for(let i=0;i<stride;i++) for(let j=0;j<3;j++){
    tint.copy(flesh).lerp(seam,(j===1 ? 1 : .76)*(1-smoothstep(Math.abs(cuts[i].u),.53,.73)))
    tint.toArray(colors,3*(2*sideLength+j*stride+i))
  }
  g.setIndex(indices)
  p.setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',p)
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  const mesh=new T.Mesh(g,skin)
  mesh.name=s<0 ? 'rightEyelid' : 'leftEyelid'
  mesh.frustumCulled=false
  let previous=-1, previousPuff=0
  function close(value,puff=0) {
    const w=Math.round(value*64)/64
    mesh.visible=w>.015
    if(!mesh.visible || (w===previous && puff===previousPuff)) return w<.984
    previous=w
    previousPuff=puff
    // Actual lid surfaces move over a fixed, round eyeball. After closure,
    // one continuous skin surface around the eye crease retains the bulge.
    const contraction=smoothstep(w,.84,.984)
    const upperProgress=w**.82, lowerProgress=w**1.68
    const crease=smoothstep(w,.91,.984)
    const keepCaps=w<.984
    g.setDrawRange(keepCaps ? 0 : capsIndexCount,keepCaps ? indices.length : indices.length-capsIndexCount)
    for(let i=0;i<stride;i++) {
      const {u,x,edge,iris,depth:sample}=cuts[i]
      const arc=clamp(.165+.023*puff-(.54+.095*puff)*u*u,-edge,edge)
      const lo=lerp(-iris,arc,lowerProgress), hi=lerp(iris,arc,upperProgress)
      function place(j,v,creasePoint=false) {
        const k=clamp((v/outer+1)*12,0,23.999999), sampleIndex=Math.floor(k)
        const z=lerp(sample[sampleIndex],sample[sampleIndex+1],k-sampleIndex)
        const r2=u*u+v*v, y=eyeY+eyeRadius*v, soft=orbitalRise(x,y,puff)
        // All the permanent eyelid volume is the continuous upper cheek.
        // At the outside of a partial blink, tuck the temporary flap into
        // that skin; keep it above the iris only in the overlap zone.
        const iris=eyeBulge*eyeDome(r2)+.0035
        const edgeT=smoothstep(Math.sqrt(r2),1.002,outer)
        const drape=lerp(Math.max(soft+.003,iris),soft-.007,edgeT)
        const raise=creasePoint
          ? (keepCaps ? lerp(drape,soft+.003,contraction)+.0017 : soft+.0034)
          : lerp(drape,soft+.0008,contraction)
        p.setXYZ(j,x,y,z+raise)
      }
      if(keepCaps) for(let j=0;j<levels.length;j++) {
        place(j*stride+i,lerp(hi,edge,levels[j]))
        place(sideLength+j*stride+i,lerp(lo,-edge,levels[j]))
      }
      const thickness=(.068+.054*puff)*crease*(1-smoothstep(Math.abs(u),.44,.72))
      // A closed laugh has a fuller dark band and a soft transition into
      // the lid; a quick ordinary blink still has its original fine line.
      for(let j=0;j<3;j++) {
        tint.copy(flesh).lerp(seam,(j===1 ? 1 : .76-.094*puff)*
          (1-smoothstep(Math.abs(u),.53,.73)))
        tint.toArray(colors,3*(2*sideLength+j*stride+i))
      }
      for(let j=0;j<3;j++) place(2*sideLength+j*stride+i,arc+(j-1)*thickness,true)
    }
    g.computeVertexNormals()
    p.needsUpdate=true
    g.attributes.color.needsUpdate=true
    return keepCaps
  }
  mesh.visible=false
  return {mesh,close}
}

// A swept, rounded digit blended into the palm. Taper only the last two
// rings into a blunt tip; a spherical cap on each finger looks like beads.
function digit(points, radius, tint) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  const sides = 8, scale = [1.12,1.1,1,.96,.92,.86,.69,.41,0]
  const span = [0,.2,.42,.62,.78,.89,.95,.985,1]
  const g = new T.TubeGeometry(path,scale.length-1,radius,sides,false)
  const pos = g.attributes.position
  const v = new T.Vector3()
  for (let i=0;i<scale.length;i++) {
    const center = path.getPointAt(i/(scale.length-1))
    const offset = path.getPointAt(span[i])
    for (let j=0;j<=sides;j++) {
      const k = (sides+1)*i+j
      v.fromBufferAttribute(pos,k).sub(center).multiplyScalar(scale[i]).add(offset)
      pos.setXYZ(k,v.x,v.y,v.z)
    }
  }
  g.computeVertexNormals()
  return solid(g,tint)
}

// Bake both poses once; changing modes swaps a buffer, not a set of draws.
// s mirrors the thumb and the shorter outside finger, not the forward curl.
function palm(s, grip, cup=false) {
  const fingers = [
    oval(0,-.022,.004,cup ? .048 : .051,.052,cup ? .028 : .034,tips),
    digit([[-s*.028,-.012,0],[-s*.055,-.028,.012],[-s*.064,-.041,.035],
      [-s*(cup ? .048 : .057),-.047,cup ? -.018 : grip ? .05 : .058]],.015,tips),
  ]
  for (let i=0;i<4;i++) {
    const x = s*(i-1.5)*.023, length = [.112,.12,.111,.097][i]
    fingers.push(digit(grip
      ? [[x,-.043,.013],[x,-.063,.039],[x,-.079,.027],[x,-.072,-.004]]
      : cup ? [[x,-.039,.006],[x*1.03,-.068,.004],[x*1.1,-length+.022,-.013],
        [x*1.1,-length+.003,-.037]]
      : [[x,-.04,.01],[x*1.14,-.071,.015],[x*1.3,-length+.019,.024],
        [x*1.31,-length,.039]],i===3 ? .012 : .0135,tips))
  }
  return mergeGeometries(fingers)
}

function webbedFoot(s) {
  // A raised heel flows into a broad, flat web without stacked ankle cuffs.
  const sole = new T.SphereGeometry(1,20,14)
  const p = sole.attributes.position
  for (let i=0;i<p.count;i++) {
    const z = p.getZ(i), t = smoothstep(z,-.7,.45)
    const height = lerp(.052,.025,t)
    p.setXYZ(i,p.getX(i)*lerp(.05,.072,t),height*(1+p.getY(i))-.066,.051+z*.115)
  }
  sole.computeVertexNormals()
  const pieces = [solid(sole,tips)]
  for (let i=-1;i<=1;i++) {
    const x = i*s*.041
    pieces.push(digit([[x*.72,-.04,.091],[x,-.042,.138],
      [x*1.2,-.042,.174-.012*i*i],[x*1.19,-.042,.199-.018*i*i]],.021,tips))
  }
  return mergeGeometries(pieces)
}

// Smooth tapered limbs. Only thirteen rings move; reusable buffers keep
// elbows and knees continuous while reaching for the bars and pedals.
function limb(root, material, arm) {
  const widths = arm ? [.012,.04,.062,.073,.078,.077,.075,.073,.070,.064,.055,.043,.034]
    : [.02,.072,.096,.109,.113,.109,.102,.091,.079,.066,.051,.036,.029]
  const rows = widths.length-1, sides = 14
  const g = new T.PlaneGeometry(1,1,sides,rows)
  const p = g.attributes.position.setUsage(T.DynamicDrawUsage)
  const n = g.attributes.normal.setUsage(T.DynamicDrawUsage)
  const colors = []
  const angles = Array.from({length:sides+1}, (_,i) => i/sides*Math.PI*2)
  const cos = angles.map(Math.cos), sin = angles.map(Math.sin)
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const axis = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3()
  const normal = new T.Vector3(), blended = new T.Vector3(), jointShade = new T.Vector3()
  const mid = new T.Vector3(), start = new T.Vector3(), end = new T.Vector3()
  for (let i=0;i<=rows;i++) {
    const shade = new T.Color(arm ? shell : honey).lerp(new T.Color(tips), smoothstep(i,arm?9:8,12))
    for (let j=0;j<=sides;j++) colors.push(shade.r,shade.g,shade.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  const mesh = new T.Mesh(g,material)
  mesh.frustumCulled = false
  root.add(mesh)
  function bend(shadeRotation) {
    // At the waterline the same shoulder/hip normal has to follow the leaned body.
    if (shadeRotation) jointShade.set(0,arm ? .20 : -.23,0).applyQuaternion(shadeRotation)
    else jointShade.set(0,arm ? .20 : -.23,0)
    // The control point makes the midpoint of the Bézier hit the joint.
    mid.copy(b).multiplyScalar(2).addScaledVector(a,-.5).addScaledVector(c,-.5)
    for (let i=0;i<=rows;i++) {
      const t = i/rows, r = widths[i]
      start.lerpVectors(a,mid,t)
      end.lerpVectors(mid,c,t)
      axis.subVectors(end,start).normalize()
      u.set(1,0,0).addScaledVector(axis,-axis.x).normalize()
      v.crossVectors(u,axis)
      start.lerp(end,t)
      for (let j=0;j<=sides;j++) {
        const k=i*(sides+1)+j
        const x = u.x*cos[j] + v.x*sin[j]
        const y = u.y*cos[j] + v.y*sin[j]
        const z = u.z*cos[j] + v.z*sin[j]
        p.setXYZ(k,start.x+r*x,start.y+r*y,start.z+r*z)
        // Match the pear-shaped torso's shading at shoulder and hip seams.
        normal.set(x,y,z)
        if (i<6) {
          blended.set(start.x+r*x,start.y+r*y-a.y,1.24*(start.z+r*z-a.z)).add(jointShade).normalize()
          normal.lerp(blended,1-smoothstep(i,2,6)).normalize()
        }
        n.setXYZ(k,normal.x,normal.y,normal.z)
      }
    }
    p.needsUpdate = n.needsUpdate = true
  }
  return {a,b,c,bend,mesh}
}

// Normalized breaststroke in metres relative to the waterline. The arms
// catch and sweep before the heels gather; the feet whip out and close
// during the forward reach, followed by a genuine low-motion glide.
const swimArms = [
  // time, elbow x/y/z, wrist x/y/z, wrist yaw
  [0,   .176,-.034,.55,  .125,.026,.850, .05],
  [.13, .239,-.038,.54,  .286,.051,.798, .48],
  [.27, .352,-.057,.43,  .486,-.018,.559, .98],
  [.41, .352,-.102,.33,  .268,-.108,.407, .38],
  [.55, .232,-.141,.31,  .106,-.093,.481,-.43],
  [.72, .183,-.075,.45,  .128,.005,.723,-.17],
  [.86, .168,-.033,.535, .120,.023,.843, .02],
  [1,   .176,-.034,.55,  .125,.026,.850, .05],
]
const swimLegs = [
  // time, knee x/y/z, ankle x/y/z, toe turnout
  [0,   .142,-.279,-.638,.117,-.241,-1.027,.10],
  [.24, .190,-.305,-.614,.156,-.257,-.970, .18],
  [.40, .283,-.354,-.514,.307,-.204,-.735, .63],
  [.52, .352,-.308,-.533,.451,-.233,-.751,1.01],
  [.65, .274,-.296,-.624,.315,-.265,-.932, .67],
  [.81, .148,-.267,-.682,.126,-.239,-1.049,.16],
  [1,   .142,-.279,-.638,.117,-.241,-1.027,.10],
]

function swimKey(track,t,joint,end,s) {
  let i = 0
  const last = track.length-1
  while (i<last-1 && track[i+1][0]<t) i++
  const a=track[i], b=track[i+1], p=track[i-1] || track[last-1], n=track[i+2] || track[1]
  const t0=i===0 ? p[0]-1 : p[0], t3=i===last-1 ? n[0]+1 : n[0]
  const span=b[0]-a[0], u=(t-a[0])/span
  const weight=u*u*(3-2*u), tangent=span*u*(1-u)
  function value(k) {
    return lerp(a[k],b[k],weight)+tangent*(
      (b[k]-p[k])*(1-u)/(b[0]-t0) - (n[k]-a[k])*u/(t3-a[0]))
  }
  joint.set(s*value(1),value(2),value(3))
  end.set(s*value(4),value(5),value(6))
  return value(7)
}

// The enamel is two light, rounded arcs inside the moving oral cavity.
// Each visible crown is connected to the row at its root, not a free block.
function dentition(body,skin) {
  const strips=[
    {lower:false,steps:76,half:.79,arch:4.5},
    {lower:true,steps:40,half:.34,arch:1},
  ]
  const rows=[0,.19,.48,.70,.87,1]
  const g=new T.BufferGeometry()
  const positions=[], colors=[], index=[]
  const ivory=new T.Color(), ivar=new T.Color(), tmp=new T.Vector3()
  for (const strip of strips) {
    const {lower,steps}=strip
    strip.start=positions.length/3
    for (let r=0;r<rows.length;r++) for(let i=0;i<=steps;i++) {
      const k=strip.start+r*(steps+1)+i, u=2*i/steps-1, w=rows[r]
      const warmth=smoothstep(Math.abs(u),.56,1)
      ivory.setHex(lower ? 0xffecd0 : 0xffefd5)
        .lerp(ivar.setHex(lower ? 0x9b6959 : 0xba8e74),.32*warmth+.58*smoothstep(w,.67,1))
        .toArray(colors,3*k)
      positions.push(0,0,0)
      if (i<steps && r<rows.length-1) {
        const l=k+steps+1
        if(lower) index.push(k,k+1,l,k+1,l+1,l)
        else index.push(k,l,k+1,k+1,l,l+1)
      }
    }
  }
  g.setIndex(index)
  const p=new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',p)
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh=new T.Mesh(g,skin)
  mesh.name='laughTeeth'
  mesh.frustumCulled=false
  body.add(mesh)
  let cachedOpening=-1,cachedPitch=0
  function update(open,pitch) {
    mesh.visible=open>.32
    if (!mesh.visible || (open===cachedOpening && pitch===cachedPitch)) return
    cachedOpening=open
    cachedPitch=pitch
    const bending=smoothstep(pitch,.025,.19)
    // Keep the short first smile, then expose the side crowns and a taller
    // enamel surface in a wide laugh. Scallops are tied to real arc length.
    const wide=smoothstep(open,.48,.85)
    const span=smoothstep(open,.465,.76)
    const mid=smoothstep(open,.47,.60)*(1-smoothstep(open,.69,.86))
    for (const {lower,steps,half,arch,start} of strips) {
      const baseline=half+(lower ? .19*bending+.045*smoothstep(open,.55,.90) : .033*bending)
      const width=baseline+(lower ? .171 : .121)*span
      const frequency=arch*(1+(width-baseline)/half)
      const corner=lerp(.74,lower ? .82 : .88,span)
      const height=lower ? lerp(.015,.019,smoothstep(open,.60,.91))+.0095*wide
        : .026+.016*wide
      for (let i=0;i<=steps;i++) {
        const u=2*i/steps-1, u2=u*u
        const reveal=lower ? smoothstep(open,.326+.041*u2,.569+.065*u2-.037*mid)
          : smoothstep(open,.31+.135*u2,.70+.11*u2-.074*mid)
        const angle=(frequency*u+(lower ? lerp(1,.5,wide) : 0))*2*Math.PI
        const crest=.5+.5*Math.cos(angle)
        const scallop=lerp(.66+.34*crest**.79,
          .70+.30*Math.sin(crest*Math.PI*.5)**.9,wide)
        const extent=(1-smoothstep(Math.abs(u),corner,1))*height*scallop*reveal
        const mouthU=u*width*mouthWidth(open)
        const phi=mouthSpread*mouthU
        const y=mouthBoundary(mouthU,open,lower)
        sampleProfile(profile,y,tmp)
        const lipX=tmp.x*Math.sin(phi)
        const lipZ=shellDepth(tmp.y,tmp.z,Math.cos(phi),y)+lipDepth(mouthU,y,open)
          +(lower ? jawDepth(mouthU,y,open,pitch) : 0)
        for(let j=0;j<rows.length;j++) {
          const w=rows[j]
          // The lip hides the crown root; the row follows the arch in depth.
          // A short pair clears the lower lip of the first toothed smile.
          // It is wholly buried in the initial, undecorated lip separation.
          const lift=lower ? extent*w-.004-.011*(1-reveal)
            : .004-.006*bending-extent*w+.009*(1-reveal)
          const setback=lower ? lerp(.008,.013,smoothstep(open,.60,.89))-.004*bending
            : .012-.004*bending
          const z=lipZ-setback-(lower ? .018-.006*span-.005*mid
            : .030-.007*span-.010*mid)*u2-.028*(1-reveal)+.003*mid
            + (.005-.003*u2)*Math.sin(w*Math.PI)*reveal
          tmp.set(lipX,y+lift,z)
          bendHead(tmp,pitch)
          p.setXYZ(start+j*(steps+1)+i,tmp.x,tmp.y,tmp.z)
        }
      }
    }
    g.computeVertexNormals()
    p.needsUpdate=true
  }
  mesh.visible=false
  return {mesh,update}
}

// +Z is forward; root is placed at ground level, coinciding with the bike
// origin while riding. The caller owns yaw, translation and the stride clock.
export function createFrog() {
  const root = new T.Group()
  root.name = '奶蛙'
  const skin = new T.MeshStandardMaterial({vertexColors:true,roughness:.78})
  function parts(parent, pieces) {
    const mesh = new T.Mesh(mergeGeometries(pieces),skin)
    parent.add(mesh)
    return mesh
  }
  const {mesh:body,sculpt} = frogBody()
  const torso = frogBody(body.material)
  body.name = 'fullBody'
  torso.name = 'torso'
  // Compensate for looking down a wide-angle lens: preserve the bib and
  // shoulders, but leave room above the belly silhouette for the knees.
  torso.geometry.scale(1,1,.84).translate(0,0,-.018)
  torso.matrixAutoUpdate = false
  root.add(body,torso)
  const face=new T.Group()
  body.add(face)
  const teeth=dentition(body,skin)
  const facePivot=new T.Vector3(0,pivotY,pivotZ), target=new T.Vector3()
  const wrist=new T.Quaternion(), rotation=new T.Euler()
  let lastOpen=0, lastHead=0, lastEyePuff=0
  const limbs = [-1,1].map(s => {
    const eye=parts(face,eyeLens(s))
    eye.name=s<0 ? 'rightEye' : 'leftEye'
    eye.position.set(eyeX*s,eyeY,eyeShell(eyeX*s,eyeY))
    const lid=eyelid(s,skin)
    face.add(lid.mesh)
    const open = palm(s,false), grip=palm(s,true), cup=palm(s,false,true)
    open.morphAttributes.position=[cup.attributes.position]
    open.morphAttributes.normal=[cup.attributes.normal]
    const hand = new T.Mesh(open,skin), foot = new T.Mesh(webbedFoot(s),skin)
    hand.name = s<0 ? 'rightHand' : 'leftHand'
    foot.name = s<0 ? 'rightFoot' : 'leftFoot'
    root.add(hand,foot)
    return {eye,lid,hand,foot,open,grip,arm:limb(root,skin,true),leg:limb(root,skin,false),s}
  })
  root.traverse(obj => { if (obj.isMesh) obj.receiveShadow = true })

  function swim(time,phase,firstPerson) {
    const treading=!Number.isFinite(phase)
    const raw=treading ? time*.64 : phase/(2*Math.PI)
    const q=raw-Math.floor(raw)
    const upstroke=treading ? .42+.29*Math.sin(raw*2*Math.PI)
      : smoothstep(q,.13,.34)*(1-smoothstep(q,.39,.67))
    const tilt=treading ? .72-.08*upstroke : 1.115-.29*upstroke
    const head=Math.round(220*(.31-.12*upstroke-tilt))/220
    body.visible=!firstPerson
    torso.visible=false
    body.rotation.set(tilt,0,treading ? .029*Math.sin(raw*2*Math.PI) : 0)
    body.scale.set(1,1,1)
    body.position.set(0,-.16+.078*upstroke,-.072-.02*upstroke)
    body.position.add(target.set(0,-.90,0).applyQuaternion(body.quaternion))
    body.updateMatrix()
    if(!firstPerson) {
      if (lastOpen!==0 || head!==lastHead || lastEyePuff!==0) {
        sculpt(0,head)
        lastOpen=0
        lastHead=head
        lastEyePuff=0
      }
      face.rotation.x=head
      face.position.copy(facePivot).sub(target.copy(facePivot).applyQuaternion(face.quaternion))
      teeth.update(0,head)
    }
    for (const {arm,leg,eye,lid,hand,foot,open,s} of limbs) {
      arm.a.set(s*.144,1.145,-.016).applyMatrix4(body.matrix)
      arm.mesh.visible=hand.visible=true
      leg.mesh.visible=foot.visible=!firstPerson
      const blink=1-smoothstep(Math.abs(time%4.3-3.6),.018,.1)
      eye.visible=lid.close(blink)
      hand.geometry=open
      hand.morphTargetInfluences[0]=.28+.12*upstroke
      if(treading) {
        const cycle=raw*2*Math.PI
        const sweep=Math.sin(cycle), lift=Math.cos(cycle)
        arm.b.set(s*(.243+.034*sweep),-.108,.228+.026*lift)
        arm.c.set(s*(.299+.080*sweep),-.033+.039*lift,.371+.058*sweep)
        hand.rotation.set(-1.24,.34*s+.36*s*sweep,-.12*s)
        if (!firstPerson) {
          const kick=Math.sin(cycle+s*1.40)
          leg.b.set(.22*s,-.404+.06*kick,-.330)
          leg.c.set(s*(.201+.074*kick),-.455-.06*kick,-.575+.10*kick)
          foot.rotation.set(.36*kick,Math.PI-.38*s,0)
        }
      } else {
        const turn=swimKey(swimArms,q,arm.b,arm.c,s)
        hand.rotation.set(-1.53+.41*upstroke,turn*s,-.11*s)
        if (!firstPerson) {
          const toes=swimKey(swimLegs,q,leg.b,leg.c,s)
          foot.rotation.set(.12+.36*upstroke,Math.PI-s*toes,-s*.10*upstroke)
        }
      }
      if (firstPerson) {
        // At eye level keep the visible forearm, not a shoulder that fills
        // a corner when the camera pitches down towards the water.
        arm.a.lerp(arm.b,.56)
        arm.b.lerp(arm.c,.22)
      }
      arm.bend(body.quaternion)
      hand.position.copy(arm.c)
      if (!firstPerson) {
        leg.a.set(s*.131,.617,-.008).applyMatrix4(body.matrix)
        leg.bend(body.quaternion)
        foot.position.copy(leg.c)
      }
    }
  }

  function update({time=0, speed=0, phase=0, bikePose, firstPerson=false, airborne=false,
    strideForward=1, strideRight=0, laughTime=null, swimming=false, swimPhase=null}={}) {
    if (swimming && !bikePose) {
      swim(time,swimPhase,firstPerson)
      return
    }
    body.visible = !firstPerson
    torso.visible = firstPerson
    // Looking along +Z, camera-right is -X. In chase view the root already
    // turns toward the direction of travel.
    const forward = firstPerson ? clamp(strideForward,-1,1) : 1
    const lateral = firstPerson ? -clamp(strideRight,-1,1) : 0
    const stride = clamp(Math.abs(speed)/1.55,0,1)
    const sprint = smoothstep(Math.abs(speed),1.55,4.6)
    const bob = .006*Math.sin(3*time)
    // Throw back, regrip, double over, then bounce into a shorter laugh.
    // Use elapsed seconds directly: no drift or residual pose after a cancel.
    const t = !bikePose && !airborne && laughTime>0 && laughTime<FROG_LAUGH_DURATION ? laughTime : 0
    const actionHold=smoothstep(t,0,.31)*(1-smoothstep(t,2.84,FROG_LAUGH_DURATION))
    const restHold=airborne || bikePose ? 0 : (firstPerson ? .60 : .88)*(1-smoothstep(Math.abs(speed),.055,.84))
    const hold=lerp(restHold,1,actionHold)
    const arch = smoothstep(t,.41,.68)*(1-smoothstep(t,1.48,1.78))
    const regrip = smoothstep(t,1.13,1.38)*(1-smoothstep(t,1.42,1.70))
    const fold = smoothstep(t,1.50,1.97)*(1-smoothstep(t,2.18,2.60))
    const reprise = smoothstep(t,2.25,2.58)*(1-smoothstep(t,2.77,3.15))
    const breath = smoothstep(t,2.11,2.24)*(1-smoothstep(t,2.30,2.48))
    const laugh = smoothstep(t,.31,.61)*(1-smoothstep(t,2.86,3.14))*(1-.58*breath)
    const windup = smoothstep(t,0,.24)*(1-smoothstep(t,.24,.42))
    const pulse = laugh*(.5-.5*Math.cos(t*16.4+.56*Math.sin(t*7)))
    const bend = .09*windup-.29*arch+.39*fold-.11*reprise+.062*pulse
    const squat = .038*windup+.024*arch+.105*fold+.032*pulse
    const roll = laugh*.032*Math.sin(t*6.4)
    const anticipation=smoothstep(t,.19,.35)*(1-smoothstep(t,.47,.64))
    const actingSquint=Math.max(anticipation,smoothstep(laugh,.06,.39))
    const puff=Math.round(24*smoothstep(actingSquint,.70,1))/24
    if (!firstPerson) {
      const opening=Math.round(80*clamp(laugh-.25*pulse+.24*reprise,0,1))/80
      const head=Math.round(220*(-.33*arch+.19*fold-.16*reprise+.038*pulse))/220
      if (opening!==lastOpen || head!==lastHead || puff!==lastEyePuff) {
        sculpt(opening,head,puff)
        lastOpen=opening
        lastHead=head
        lastEyePuff=puff
      }
      face.rotation.x=head
      face.position.copy(facePivot).sub(target.copy(facePivot).applyQuaternion(face.quaternion))
      teeth.update(opening,head)
    }
    // Pitch about the hips, not about the ground or the axle.
    body.rotation.set(bikePose ? .145 : .09*sprint+bend*(firstPerson ? .22 : 1), 0,
      bikePose ? 0 : -.05*stride*Math.cos(phase)+roll)
    body.scale.set(1+.027*pulse,1-.028*pulse,1+.035*pulse)
    if (bikePose) {
      body.position.copy(bikePose.saddle)
      body.position.y -= .022
    } else body.position.set(0, .425+bob+stride*.028*Math.cos(2*phase)-squat,
      firstPerson ? 0 : .109*arch-.102*fold)
    body.position.add(target.set(0,-.425*body.scale.y,0).applyQuaternion(body.quaternion))
    body.updateMatrix()
    if (firstPerson) {
      torso.matrix.copy(body.matrix)
      torso.matrixWorldNeedsUpdate = true
    }
    for (const [i,{eye,lid,hand,foot,open,grip,arm,leg,s}] of limbs.entries()) {
      leg.mesh.visible=foot.visible=true
      hand.geometry = bikePose ? grip : open
      hand.morphTargetInfluences[0]=hold*(1-.43*regrip)
      const blink=(1-smoothstep(Math.abs(time%4.3-3.6),.018,.112))
      const squeeze=Math.max(blink,actingSquint)
      eye.visible=lid.close(squeeze,puff)
      arm.a.set(s*.146,firstPerson ? 1.092 : 1.16,0).applyMatrix4(body.matrix)
      leg.a.set(s*.125,.58,0).applyMatrix4(body.matrix)
      if (bikePose) {
        const pedal = bikePose.pedals[i]
        arm.c.copy(bikePose.grips[i])
        arm.c.y += .045
        arm.c.z -= .018
        arm.b.lerpVectors(arm.a,arm.c,.5)
        arm.b.x = .366*s
        arm.b.z -= .04
        arm.b.y -= .04
        leg.c.copy(pedal)
        leg.c.y += .076
        leg.c.z -= .07
        leg.b.lerpVectors(leg.a,leg.c,.5)
        leg.b.x = s*.224
        leg.b.z += .15 + (pedal.y-.30)*.58
        leg.b.y += .1
        hand.rotation.set(-.53,0,0)
        foot.rotation.set(0,0,0)
      } else {
        const swing = s*stride*Math.sin(phase)
        const lift = Math.max(0,s*Math.cos(phase))*stride
        leg.c.set(.21*s+lateral*swing*.124, .066+lift*(.12+.128*sprint),
          (firstPerson ? .085 : 0)+forward*swing*(.25+.108*sprint))
        leg.b.lerpVectors(leg.a,leg.c,.52)
        leg.b.z += (firstPerson ? .077 : .053) + .1*lift + .85*squat
        leg.b.x += s*(.024+.41*squat)
        arm.c.set(s*(.394+.024*Math.abs(lateral))-.036*lateral*swing,
          .618+.055*Math.abs(swing)+.124*sprint,
          (firstPerson ? .276 : .087)-swing*forward*(.195+.113*sprint))
        arm.b.lerpVectors(arm.a,arm.c,.5)
        arm.b.x = .375*s
        arm.b.z -= .054+.08*sprint
        arm.b.y -= .011
        if (airborne) {
          leg.c.y += .098
          leg.c.z -= .13
          arm.c.x += s*.19
          arm.c.y += .23
        }
        hand.rotation.set((firstPerson ? -.56 : -.08)+.32*forward*swing,-s*.66,-s*.12)
        foot.rotation.set(.32*lift,.38*s+.24*lateral,0)
        if (hold>0) {
          // Rotate each thumb up. Fingers wrap towards the centre of the bib;
          // elbows stay out while the wrists trace an arc around the abdomen.
          const height=.785+.015*s+.059*arch-.056*fold+.02*pulse+.094*regrip+.033*reprise
          target.set(s*(.16-.034*fold+.025*regrip),height,
            (firstPerson ? .329 : .371)+.032*regrip).applyMatrix4(body.matrix)
          arm.c.lerp(target,hold)
          arm.c.z += .06*Math.sin(hold*Math.PI)
          target.set(s*(.364+.019*regrip),.869+.013*s+.024*pulse+.068*regrip,firstPerson ? .181 : .159).applyMatrix4(body.matrix)
          arm.b.lerp(target,hold)
          wrist.setFromEuler(rotation.set(-.15+.21*regrip,(.47+.18*regrip)*s,(-1.45+.30*regrip)*s))
          hand.quaternion.slerp(wrist.premultiply(body.quaternion),hold)
        }
      }
      leg.bend()
      arm.bend()
      hand.position.copy(arm.c)
      foot.position.copy(leg.c)
    }
  }
  update()
  return {root,update}
}
