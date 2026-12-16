import * as T from 'three'

const SIZE = 512, CELL = 128, CELLS = 4, BARK = 12
const { lerp, smoothstep } = T.MathUtils
const turn = 2 * Math.PI
const vec = (x,y,z) => new T.Vector3(x,y,z)
function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

function drawSpray(ctx, variant, tile) {
  const random = seeded(234926 + variant * 2729 + tile * 691)
  const leafWidth = [4.8, 3.45, 5.45][variant]
  function blade(x, y, angle, length, width, shade) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    const ramp = ctx.createLinearGradient(0, -width, 0, width)
    ramp.addColorStop(0, `rgb(${shade-19},${shade-11},${shade-22})`)
    ramp.addColorStop(.42, `rgb(${shade+5},${shade+10},${shade-2})`)
    ramp.addColorStop(1, `rgb(${shade-21},${shade-12},${shade-27})`)
    ctx.fillStyle = ramp
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.bezierCurveTo(length*.21,-width*.96,length*.67,-width*1.29,length,0)
    ctx.bezierCurveTo(length*.71,width*.88,length*.28,width*1.09,0,0)
    ctx.fill()
    ctx.strokeStyle = 'rgba(229,228,197,.30)'
    ctx.lineWidth = .60
    ctx.beginPath()
    ctx.moveTo(length*.06, 0)
    ctx.quadraticCurveTo(length*.52,-width*.13,length*.84,0)
    ctx.stroke()
    ctx.restore()
  }

  // Compound sprays have tapered stems and leaves at alternate nodes.
  // Start inward and let the leaf tips arc out rather than fill a square.
  const branches = [
    [55,100,-1.50,73], [55,94,-.53,52], [48,82,-2.43,43], [56,70,-.34,39],
    [59,71,-2.05,49], [85,73,-.86,35], [24,60,-1.16,30], [62,89,.14,34],
  ]
  const shade = [204,218,227][variant]
  // Denser inner sprays support the crown at distance, but still consist
  // entirely of overlapping leaves: corridors between limbs stay open.
  const fill=tile%4===3?75:tile%4===2?49:18
  const spin=random()*turn
  for(let i=0;i<fill;i++) {
    const a=spin+i*2.39996
    const radius=Math.sqrt((i+.4)/fill)*(.83+.26*random())
    const x=62+radius*Math.cos(a)*41,y=60+radius*Math.sin(a)*41
    const length=(11+random()*13)*(1.15-.18*radius)
    blade(x,y,a+(random()-.5)*1.8,length,leafWidth*(1.20+.44*random()),
      shade-17+Math.floor(random()*30))
  }
  for (const [ox, oy, base, reach] of branches) {
    const angle = base + (random()-.5)*.25
    const count = 3 + Math.floor(random()*3)
    ctx.strokeStyle = 'rgba(90,82,54,.91)'
    ctx.lineWidth = .8
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + Math.cos(angle) * reach, oy + Math.sin(angle) * reach)
    ctx.stroke()
    for (let i=0; i<count; i++) {
      const t = (i+1)/(count+.55)
      const side = (i+tile)%2 ? 1 : -1
      const x = ox + Math.cos(angle)*t*reach, y = oy + Math.sin(angle)*t*reach
      const length = (13+random()*12)*(1-.19*t)
      const c = shade + Math.floor((random()-.51)*46)
      blade(x,y,angle + side*(.47+random()*.72),length,leafWidth*(.82+random()*.46),c)
      if (random() < .73) blade(x,y,angle - side*(.44+random()*.76),length*.81,leafWidth*.83,c-11)
    }
  }
}

function drawBark(ctx) {
  ctx.fillStyle = '#8a7965'
  ctx.fillRect(0,0,CELL,CELL)
  const random = seeded(7307)
  for (let i=0;i<110;i++) {
    const x = random()*CELL, y = random()*CELL
    ctx.lineWidth = .22 + random()*.92
    ctx.strokeStyle = i%3?'rgba(54,39,29,.19)':'rgba(220,200,175,.24)'
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(x+random()*2-1,y+8+random()*45)
    ctx.stroke()
  }
}

// Build alpha-weighted colour levels in linear coverage. Quantile correction
// conserves the silhouettes rather than letting distant leaves vanish when a
// hardware mip averages several alpha-tested leaves with empty texels.
function coverageMips(base) {
  const mips = [{ data: base, width: SIZE, height: SIZE }]
  let data = base, size = SIZE
  const cutoff = 112
  const coverage = new Float32Array(12)
  for (let y=0;y<SIZE;y++) for (let x=0;x<SIZE;x++) {
    const tile = Math.floor(y/CELL)*CELLS + Math.floor(x/CELL)
    if (tile<12 && base[(x+y*SIZE)*4+3]>=cutoff) coverage[tile]++
  }
  for (let tile=0;tile<12;tile++) coverage[tile] /= CELL*CELL
  while (size>1) {
    const next = size/2
    const level = new Uint8Array(next*next*4)
    for (let y=0;y<next;y++) for (let x=0;x<next;x++) {
      let a=0,r=0,g=0,b=0
      for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++) {
        const k=(2*x+dx+(2*y+dy)*size)*4
        const w=data[k+3]
        a+=w;r+=data[k]*w;g+=data[k+1]*w;b+=data[k+2]*w
      }
      const k=(x+y*next)*4
      level[k]=a>0?r/a:212
      level[k+1]=a>0?g/a:217
      level[k+2]=a>0?b/a:204
      level[k+3]=(a+2)/4
    }
    data=level
    size=next
    const cell=next/CELLS
    const corrected = level.slice()
    if (cell>=4) for(let tile=0;tile<12;tile++) {
      const hist=new Uint16Array(256)
      const bx=tile%CELLS*cell, by=Math.floor(tile/CELLS)*cell
      for (let y=0;y<cell;y++) for (let x=0;x<cell;x++) hist[level[(bx+x+(by+y)*size)*4+3]]++
      let area=0,index=255
      for (;index>0;index--) {
        area+=hist[index]
        if (area>=coverage[tile]*cell*cell) break
      }
      const scale=Math.min(1.65,Math.max(.79,cutoff/(index||1)))
      for (let y=0;y<cell;y++) for (let x=0;x<cell;x++) {
        const k=(bx+x+(by+y)*size)*4+3
        corrected[k]=Math.min(255,level[k]*scale)
      }
    }
    mips.push({data:corrected,width:next,height:next})
  }
  return mips
}

function material() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=SIZE
  const ctx=canvas.getContext('2d')
  for (let tile=0;tile<=BARK;tile++) {
    ctx.save()
    ctx.translate((tile%CELLS)*CELL,Math.floor(tile/CELLS)*CELL)
    ctx.beginPath()
    ctx.rect(0,0,CELL,CELL)
    ctx.clip()
    if (tile===BARK) drawBark(ctx)
    else drawSpray(ctx,Math.floor(tile/4),tile)
    ctx.restore()
  }
  const data=new Uint8Array(ctx.getImageData(0,0,SIZE,SIZE).data)
  // Keep colour under transparent pixels so linear filtering doesn't paint
  // a black fringe along the leaves.
  for (let i=0;i<data.length;i+=4) if (!data[i+3]) {
    data[i]=212;data[i+1]=217;data[i+2]=204
  }
  const map=new T.DataTexture(data,SIZE,SIZE,T.RGBAFormat)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=2
  map.mipmaps=coverageMips(data)
  map.needsUpdate=true

  const leaf=new T.MeshLambertMaterial({
    map, vertexColors:true, side:T.DoubleSide, opacity:1,
    alphaTest:112/255, alphaToCoverage:true,
  })
  leaf.name='campus broadleaf/matte bark'
  leaf.customProgramCacheKey=()=>'campus-cutout-silviculture-v1'
  leaf.onBeforeCompile=shader=>{
    // Bark shares geometry/draw with foliage but must stay brown even
    // when a tree is instance-tinted green or pink.
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
      T.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;',
        'vColor.rgb *= mix(instanceColor.rgb, vec3(1.), step(.75, uv.y));'))
  }
  return leaf
}

function makeGeometry() {
  const pos=[], norms=[], colors=[], uv=[], idx=[]
  const emit=(p,n,c,tile,u,v)=>{
    pos.push(p.x,p.y,p.z)
    norms.push(n.x,n.y,n.z)
    colors.push(c,c,c)
    uv.push((tile%CELLS*CELL+3+(CELL-6)*u)/SIZE,(Math.floor(tile/CELLS)*CELL+3+(CELL-6)*v)/SIZE)
  }
  function card(at, angle, tilt, width, height, bend, tile, tone) {
    const a=vec(Math.cos(angle),0,Math.sin(angle))
    const b=vec(-Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt))
    const n=a.clone().cross(b).normalize()
    const base=pos.length/3
    const sites=[[-.5,-.5],[.5,-.5],[.47,.48],[-.47,.48],[.0,.02]]
    for(let j=0;j<sites.length;j++) {
      const [u,v]=sites[j]
      const p=at.clone().addScaledVector(a,u*width).addScaledVector(b,v*height)
      const outward=at.clone().normalize()
      const normal = n.clone()
      normal.lerp(outward,normal.dot(outward)>.10?.29:.12).normalize()
      p.addScaledVector(n,bend*(j===4?1:.12+v*.15))
      emit(p,normal,tone,tile,u+.5,.5-v)
    }
    idx.push(base,base+1,base+4, base+1,base+2,base+4,
      base+2,base+3,base+4, base+3,base,base+4)
  }
  function fork(points,radii,sides=5) {
    const base=pos.length/3
    for(let i=0;i<points.length;i++) {
      const tangent=points[Math.min(points.length-1,i+1)].clone()
        .sub(points[Math.max(i-1,0)]).normalize()
      const u=vec(0,0,1).cross(tangent).normalize()
      const v=tangent.clone().cross(u)
      for (let j=0;j<=sides;j++) {
        const a=j/sides*turn
        const normal=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a))
        const p=points[i].clone().addScaledVector(normal,radii[i])
        emit(p,normal,.78+.20*i/(points.length-1),BARK,j/sides,1-i/(points.length-1))
        if (i && j) {
          const k=base+i*(sides+1)+j
          idx.push(k-sides-2,k-sides-1,k-1,k-sides-1,k,k-1)
        }
      }
    }
  }
  function finish() {
    const geo=new T.BufferGeometry()
    for(const [name,data,width] of [
      ['position',pos,3],['normal',norms,3],['color',colors,3],['uv',uv,2],
    ]) geo.setAttribute(name,new T.Float32BufferAttribute(data,width))
    geo.setIndex(idx)
    geo.computeBoundingSphere()
    return geo
  }
  return {card,fork,finish}
}

// Crown-space shape from primary forks to branch tips. Wider crowns branch
// outward lower; upright ones leave a tall airy fork before the first leaves.
const ensembles = [
  [[.49,-.09,4],[.56,.29,4],[.34,.62,3],[.13,.81,1]],
  [[.30,-.14,3],[.46,.33,4],[.45,.58,4],[.25,.83,2]],
  [[.60,-.19,4],[.66,.09,5],[.49,.36,3],[.20,.60,2]],
]
function crown(variant, near) {
  const random=seeded(2001+variant*319)
  const geo=makeGeometry()
  const leading=[
    [-.86,-.35,.49,.29,1.02],
    [-.70,-.12,.44,.37,1.34],
    [-.57,-.07,.63,.31,.96],
    [-.44,.12,.76,.30,1.16],
  ].map(([join,elbow,tall,r,flatten],i)=>{
    const angle=.39+i*turn/4+variant*.36
    const scale=variant===2?flatten*1.12:variant===1?.83:1
    const a=vec(.018*Math.cos(angle),join,.018*Math.sin(angle))
    const b=vec(.14*scale*Math.cos(angle-.22),elbow,.14*scale*Math.sin(angle-.22))
    const c=vec(r*scale*Math.cos(angle+.16),tall,r*scale*Math.sin(angle+.16))
    geo.fork([a,b,c],[.029,.029,.006],near?5:3)
    return {a,b,c,angle}
  })
  let index=0
  for(const [radius,height,count] of ensembles[variant]) {
    const spin=random()*turn
    for(let i=0;i<count;i++,index++) {
      const angle=spin+i*turn/count+(random()-.5)*.44
      const r=radius*(.79+random()*.35)
      const tip=vec(r*Math.cos(angle),height+(random()-.5)*.22,r*Math.sin(angle))
      // Each terminal shoot branches from a different point on an existing
      // leader rather than all radiating directly from the top of the trunk.
      const parent=leading.reduce((a,b)=>Math.cos(a.angle-angle)>Math.cos(b.angle-angle)?a:b)
      const joint=tip.y<parent.b.y+.15
        ? parent.a.clone().lerp(parent.b,.37+random()*.47)
        : parent.b.clone().lerp(parent.c,.22+random()*.62)
      const knee=joint.clone().lerp(tip,.52)
      knee.y+=.065+.048*random()
      knee.x+=.052*Math.sin(angle)
      knee.z-=.052*Math.cos(angle)
      if (height<.75 && (near || index%4===2)) geo.fork(near?[joint,knee,tip]:[joint,tip],
        near?[.020,.013,.0038]:[.019,.004],near?4:3)
      for(let j=0;j<5;j++) {
        const az=angle+j*2.4+random()*.7
        const slide=j===0?.78:1.02+(random()-.5)*.35
        const at=tip.clone().multiplyScalar(slide)
        at.y=tip.y+(j-2)*.076+(random()-.5)*.10
        at.x+=Math.cos(az)*(.04+random()*.16)
        at.z+=Math.sin(az)*(.04+random()*.16)
        const w=(.62+random()*.28)*(height>.7?.84:1)
        const h=(.55+random()*.26)*(variant===1?1.11:variant===2?.92:1)
        const tilt=.23+random()*1.04
        const tone=.72+.51*smoothstep(at.y,-.60,.91)+random()*.13
        if (near || j<3) geo.card(at,az,tilt,w*(near?1:1.09),h*(near?1:1.09),
          .046+random()*.051,variant*4+(near ? (index+j)%4 : 2+(index+j)%2),tone)
        else random()
      }
    }
  }
  return geo.finish()
}

function farCrown() {
  const geo=makeGeometry()
  const random=seeded(4345)
  for (let i=0;i<12;i++) {
    const angle=i*2.4
    const y=i<8?-.21+i*.078:.47
    const r=.42*(1-.75*y)
    geo.card(vec(Math.cos(angle)*r,y,Math.sin(angle)*r),angle,
      .55+random()*.87,1.05,1.05,.052,2+i%2,.96+.22*y)
  }
  return geo.finish()
}

/** Single shared alpha-tested material for foliage and forks; reuse the
 * returned shapes in InstancedMesh batches with per-tree tint/rotation. */
export function createLeafCanopies() {
  return {
    material:material(),
    variants:ensembles.map((_,i)=>({near:crown(i,true),medium:crown(i,false)})),
    distance:farCrown(),
  }
}
