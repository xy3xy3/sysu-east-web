import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildPool } from './pool.js'
import { facadeFinish } from './facade-finish.js'
import { createRoofFinishes, roofFittings } from './roof-details.js'

const brick = 0xc67555, rust = 0xb66247
const white = 0xf5f2e6, cream = 0xf0dcc1, roof = 0xeadcc7, concrete = 0xb3b5ae
const shadow = 0x374954, glass = 0x446a7b, silver = 0xb8c9ce, solar = 0x476487
const lawn = 0x80a259
const rectangle = (x, z, w, d) => [[x,z], [x+w,z], [x+w,z+d], [x,z+d]]
const arc = (x,z,r,start,end,n=6) => Array.from({length:n+1}, (_,i) => {
  const a = start + (end-start)*i/n
  return [x+Math.cos(a)*r,z+Math.sin(a)*r]
})
const pi = Math.PI

// Coordinates in each local plan follow the map: +x east, +z south.
export function buildDistricts(scene) {
  const cubes = new THREE.BoxGeometry()
  const surface = facadeFinish({trim:true})
  const walls = facadeFinish({vertexColors:true})
  const frame = new THREE.Matrix4()
  const boxes = [], shells = []
  const finishes = createRoofFinishes(scene)

  function place(x, z, angle=0) {
    frame.makeRotationY(-angle).setPosition(x,0,z)
  }
  function box(x,z,w,d,base,h,color,angle=0,roll=0) {
    const matrix = new THREE.Matrix4().makeRotationY(-angle)
    if (roll) matrix.multiply(new THREE.Matrix4().makeRotationZ(roll))
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,base+h/2,z)
    boxes.push([matrix.premultiply(frame),color])
  }
  // Keep separate batches for the north, athletics and residential districts
  // so the renderer can cull them independently at street level.
  function flush(name) {
    const mesh = new THREE.InstancedMesh(cubes, surface, boxes.length)
    const color = new THREE.Color()
    boxes.forEach(([matrix,c],i) => {
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color.setHex(c))
    })
    const meshes = [mesh]
    if (shells.length) meshes.push(new THREE.Mesh(mergeGeometries(shells),walls))
    for (const m of meshes) {
      m.name = name
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    finishes.flush(name)
    boxes.length = shells.length = 0
    frame.identity()
  }
  function solid(path,h,color,top=roof,holes=[],base=0) {
    const points = p => p.map(([x,z]) => new THREE.Vector2(x,z))
    const shape = new THREE.Shape(points(path))
    shape.holes = holes.map(p => new THREE.Path(points(p)))
    const g = new THREE.ExtrudeGeometry(shape,{depth:h, bevelEnabled:false})
    g.rotateX(pi/2).translate(0,base+h,0).applyMatrix4(frame)
    const normal = g.attributes.normal
    const colors = new Float32Array(normal.count*3)
    const wallColor = new THREE.Color(color), topColor = new THREE.Color(top)
    for (let i=0; i<normal.count; i++) {
      const c = normal.getY(i) > .9 ? topColor : wallColor
      c.toArray(colors,3*i)
    }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3))
    shells.push(g)
  }
  function edges(path,fn) {
    path.forEach((a,i) => fn(a,path[(i+1)%path.length],i))
  }
  // In a clockwise map outline the exterior normal is (dz, -dx).
  function elevation([x,z],[u,v],fn) {
    const len = Math.hypot(u-x,v-z)
    const angle = Math.atan2(v-z,u-x)
    const c = (u-x)/len, s = (v-z)/len
    fn(len,(p,out,w,d,y,h,col) => {
      box(x+c*p+s*out,z+s*p-c*out,w,d,y,h,col,angle)
    })
  }
  function rim(path,h,col=cream) {
    edges(path,(a,b) => elevation(a,b,(len,bar) => {
      bar(len/2,0,len+.1,.65,h-.1,.95,col)
      bar(len/2,0,len+.14,.84,h+.85,.16,white)
    }))
  }
  function facade(a,b,h,levels,{fin=brick,band=cream,spacing=4.8,inset=1.7,base=.4}={}) {
    elevation(a,b,(len,bar) => {
      const w = len-2*inset
      if (w<2) return
      const step = (h-base-.9)/levels
      const count = Math.max(1,Math.round(w/spacing))
      bar(len/2,0,w,.32,base,step*levels,shadow)
      for(let j=0;j<levels;j++){
        const y = base+step*j
        bar(len/2,.16,w,.16,y+.22*step,step*.62,j%3===1 ? 0x537989 : glass)
        bar(len/2,.2,w,.56,y,.22*step,band)
      }
      for(let j=0;j<=count;j++){
        const p = inset+j*w/count
        bar(p,.37,.68,.9,base,step*levels+.15,fin)
        if(j<count) bar(p+.5*w/count,.26,.14,.16,base,step*levels,silver)
      }
    })
  }
  function block(path,h,levels,{color=brick,top=roof,holes=[],skip=[],...opts}={}) {
    solid(path,h,color,top,holes)
    rim(path,h,color)
    edges(path,(a,b,i) => {
      if(!skip.includes(i)) facade(a,b,h,levels,{fin:color,...opts})
    })
    for(const hole of holes){
      rim(hole,h)
      edges(hole,(a,b) => facade(b,a,h,levels,{fin:cream,spacing:6}))
    }
  }
  function panels(x,z,w,d,y) {
    box(x,z,w+.5,d+.5,y,.38,silver)
    box(x,z,w,d,y+.38,.12,solar)
    for(let i=1;i<w/4;i++) box(x-w/2+i*4,z,.1,d,y+.50,.05,silver)
    for(let i=1;i<d/3;i++) box(x,z-d/2+i*3,w,.1,y+.50,.06,silver)
  }
  function utilities(x,z,w,d,y) {
    box(x,z,w,d,y,2.6,cream)
    box(x,z,w+.65,d+.65,y+2.6,.32,white)
    for(let i=0;i<3;i++){
      box(x+(i-1)*w/4,z,1.7,1.8,y+2.92,1.04,concrete)
      box(x+(i-1)*w/4,z,1.35,1.45,y+3.96,.1,shadow)
    }
  }

  // Lan 1: two offset courtyards with rounded corners and a glazed link.
  for(const [x,z,h] of [[1031,161,28],[1156,123,29]]){
    place(x,z)
    const path = [...arc(12,12,12,pi,pi*1.5),[95,0],...arc(83,55,12,0,pi/2),[0,67]]
    const hole = rectangle(31,20,36,24)
    block(path,h,6,{holes:[hole],skip:[6,7,14,15],color:rust})
    for (const i of [6,7,14,15]){
      const a = path[i], b = path[(i+1)%path.length]
      facade(a,b,h-4,5,{inset:2.5,fin:brick,band:rust,spacing:4.2})
      elevation(a,b,(len,bar)=>{
        bar(len/2,.3,len-1,1,h-4,.35,cream)
        for(let j=4;j<len-3;j+=3.1) bar(j,0,.78,.55,h-2.5,1.35,shadow)
      })
    }
    for(const i of [0,8]){
      for(let j=i;j<i+6;j++) {
        elevation(path[j],path[j+1],(len,bar)=>{
          bar(len/2,.04,len+.15,.27,0,h-4,glass)
          for(let k=0;k<6;k++) bar(len/2,.15,len+.23,.51,(h-4)*k/6,.48,white)
          bar(0,.22,.22,.22,0,h-4,silver)
        })
      }
    }
    for (const side of [0,1]) {
      const tx = side ? 80 : 15, tz = side ? 16 : 52
      utilities(tx,tz,13,9,h)
      panels(48,side ? 10 : 56,45,10,h)
      for(let j=0;j<3;j++) box(tx,side?36+j*6:17+j*6,14,5,h,.24,lawn)
    }
    box(48,-1.6,22,3.4,0,6.3,glass)
    box(48,-3,25,7,6.3,.58,cream)
    for(let i=-2;i<=2;i++) box(48+i*5,-5,.6,.6,0,6.3,white)
  }
  place(1126,170)
  box(15,10.5,32,21,5,11,shadow)
  for(let i=0;i<4;i++) box(15,10,32,22,5+i*3.65,.66,cream)
  for(let i=0;i<5;i++) box(4+i*5.5,10.5,.8,21.5,0,16,concrete)
  panels(15,10,23,12,16.7)

  // Lan 2 and 3 share an angular entrance plaza.
  place(1298,154)
  block(rectangle(0,0,92,61),27,6,{holes:[rectangle(27,19,38,24)],fin:cream,skip:[2]})
  facade([81,61],[12,61],23,5,{fin:cream})
  box(46,61,92,3,23,4,brick)
  for(const x of [4,88]) box(x,61,8,3,0,23,brick)
  utilities(14,30,13,10,27)
  utilities(76,30,12,10,27)
  panels(46,10,54,9,27)
  place(1397,234,.50)
  block(rectangle(0,0,63,90),26,6,{holes:[rectangle(18,20,24,50)],color:rust,fin:cream})
  panels(31,80,44,9,26)
  panels(52,45,10,51,26)
  utilities(31,10,15,9,26)
  place(0,0)
  solid([[1298,215],[1376,215],[1376,239],[1388,250],[1350,308]],1.6,concrete,cream)
  for (let i=0;i<5;i++) box(1335,236+i*1.5,51,1.5,1.6,.4*(5-i),roof)
  place(1317,343,.50)
  block([[0,0],[70,0],[70,23],[21,23],[21,54],[56,54],[56,72],[0,72]],20,5,{fin:cream})
  utilities(10,36,10,12,20)
  panels(41,11,37,10,20)
  panels(28,63,36,9,20)
  flush('Lan 1-4')

  // Lan 5A, the supercomputing center: chamfered corners and a planted roof.
  place(1164,238)
  const outline = [[0,10],[17,0],[76,0],[93,10],[93,102],[76,112],[17,112],[0,102]]
  block(outline,29,6,{color:rust,band:brick,skip:[1,5]})
  for(const z of [0,112]){
    const sign = z===0 ? -1 : 1
    box(46.5,z+sign*1.2,57,3.2,5,22,glass)
    for(let j=0;j<5;j++) box(46.5,z+3*sign,57,.4,6+4*j,.42,silver)
    for(let j=0;j<11;j++) box(21.5+5*j,z+3.1*sign,.64,.61,6,21,white)
    for(const x of [19,74]) box(x,z+3*sign,3,4,0,29,white)
    box(46.5,z+3*sign,58.5,5,27,2,white)
    box(46.5,z+4*sign,58.5,9,6,.68,white)
    for(let j=0;j<7;j++) box(46.5,z+sign*(8-j*.71),33,.72,0,.26*(j+1),cream)
  }
  box(46.5,56,30,82,29,.24,lawn)
  panels(46.5,56,11,76,29.24)
  for(const x of [9,84]){
    for(let j=0;j<10;j++) box(x,19+j*8,11,6.5,29,.24,lawn)
    for(let j=0;j<3;j++) panels(x,23+j*32,9,11,29.25)
  }
  for(const x of [22,71]) utilities(x,56,7,14,29)

  // Lan 5B's small colonnaded lantern overlooks the gate.
  place(1040,256)
  block([[0,0],[95,0],[95,66],[47,66],[47,48],[0,48]],25,5,{fin:cream,color:brick})
  panels(52,24,54,10,25)
  for(const z of [6,41]){
    for(let j=0;j<6;j++) box(28+10*j,z,8,6,25,.28,lawn)
  }
  utilities(84,50,14,9,25)
  box(14,23,20,21,25,6,white)
  for(let j=0;j<4;j++) box(8+j*4,12.5,2,.3,27,2.6,glass)
  box(14,23,15,15,31,1.4,concrete)
  const tower = arc(14,23,5,0,pi*2,16).slice(0,-1)
  solid(arc(14,23,3.8,0,pi*2,16).slice(0,-1),7,shadow,shadow,[],32.4)
  for(const [x,z] of tower) box(x,z,.79,.79,32.4,7,white)
  solid(arc(14,23,6,0,pi*2,16).slice(0,-1),1.2,concrete,white,[],39.4)
  box(14,23,.45,.45,40.6,4,white)
  box(109,30,30,24,6,8.5,glass)
  for(const y of [6,10,14.5]) box(109,30,30,26,y,.55,cream)
  for(const i of [101,109,117]) box(i,30,.87,25,0,15,concrete)
  flush('Lan 5')

  // Lan 6: the low bowed curtain wall follows the water, below the top floor.
  place(710,355,-.568)
  const frontArc = arc(100,4,60,.59,pi/2,12)
  const lan6 = [[1,0],[157,0],...arc(157,10,10,-pi/2,pi/2).slice(1),[150,20],
    ...frontArc,[1,64]]
  const courts = [rectangle(26,19,36,25),[[92,18],[129,18],[118,35],[107,42],[92,42]]]
  solid(lan6,27,brick,roof,courts)
  rim(lan6,27,brick)
  for(const hole of courts){
    rim(hole,27)
    edges(hole,(a,b)=>facade(b,a,27,6,{fin:cream}))
  }
  facade([1,0],[157,0],27,6,{spacing:4,band:brick})
  facade([1,64],[1,0],27,6,{fin:white})
  facade([56,64],[1,64],27,6,{band:rust})
  const curtain = [[150,20],...frontArc,[59,64]]
  for(let i=0;i<curtain.length-1;i++) {
    elevation(curtain[i],curtain[i+1],(len,bar)=>{
      bar(len/2,1.5,len+1,3.5,4.3,17.4,0x2c576d)
      for(let j=0;j<4;j++) {
        bar(len/2,3.25,len+.64,.29,5.4+j*4.1,2.94,0x426e80)
        bar(len/2,3.32,len+.68,.3,5.1+j*4.1,.22,silver)
      }
      bar(len/2,2,len+1,5.7,4,.49,cream)
      bar(len/2,1.8,len+1,4.2,21.7,.5,cream)
      for(let j=0;j<len-.5;j+=3) bar(j,3.43,.13,.2,4.48,17.2,shadow)
      for(let j=2;j<len;j+=5) bar(j,0,1.5,.5,23.2,1.55,glass)
    })
  }
  for(let i=1;i<7;i++){
    elevation(lan6[i],lan6[i+1],(len,bar)=>{
      bar(len/2,.1,len+.26,.41,0,25,glass)
      for(let j=1;j<=6;j++) bar(len/2,.2,len+.5,.71,j*4,.56,white)
      bar(.1,.2,.41,.5,0,25,cream)
    })
  }
  for(let j=0;j<12;j++) box(13+j*11,9,9,9,27,.33,lawn)
  panels(48,54,63,9,27)
  panels(77,29,9,30,27)
  utilities(13,31,12,13,27)
  utilities(137,13,11,8,27)
  flush('Lan 6')

  // Arena: gently cambered sheet roof, side fins, north portico and stairs.
  place(940,974)
  box(0,0,84,83,0,5.2,rust)
  box(0,0,85,84,5.2,.56,cream)
  box(0,0,77,76,5.76,16,shadow)
  box(0,0,73,74,21.76,2.1,concrete)
  box(0,-39,44,13,5.76,14,brick)
  box(0,-44,44,6,0,5.76,rust)
  box(0,-45.6,22,.3,5.76,3.7,glass)
  for(let i=-3;i<=3;i++) box(3*i,-45.9,.25,.35,5.76,3.7,silver)
  box(0,-46.5,25,3,9.46,.42,cream)
  box(0,-45.6,29,.4,11,6.3,rust)
  box(0,-45.9,27,.4,11.8,4.7,brick)
  for(const side of [-1,1]){
    for(let i=0;i<15;i++) box(39*side,-35+i*5,2.6,2.2,5.76,17.3,white)
    for(let i=0;i<4;i++) box((28+i*3)*side,-39,1.8,6,5.76,17,white)
    box(40*side,0,2.6,77,10,12,0xd1d6d3)
    for(let i=0;i<5;i++) box(23*side,38+i*1.6,10,1.62,0,(5-i)*1.16,cream)
  }
  for(let i=0;i<11;i++) box(-35+i*7,39,5.3,3,10,14,white)
  for(let i=0;i<15;i++){
    const w = 32-i*.6
    box(0,-54.1+i*.55,w,.56,0,(i+1)*.38,roof)
  }
  const height = x => 26-.0014*x*x
  for(let i=-7;i<=7;i++){
    const x = 6*i, roll = Math.atan(-.0028*x)
    const h = height(x)
    box(x,0,6.07,89,h-1.55,1.55,white,0,roll)
    box(x+2.96,0,.11,89,height(x+2.96),.1,concrete)
    if(i>-7 && i<7){
      for(const z of [7,16]) {
        box(x,z,5.6,7,h+.01,.2,0xb66250,0,roll)
        box(x,z,.12,7,h+.21,.03,cream)
      }
    }
  }
  box(0,31,55,7,25.15,2.5,silver)
  box(0,31,56,8,27.65,.55,white)

  // Colour blocks in the stands are visible from across the athletic field.
  place(1078,934)
  box(-4,0,26,131.6,0,3.2,concrete)
  box(-10,0,14,131.6,3.2,6.2,cream)
  for(let i=0;i<14;i++){
    const x = 17-i*1.45, y = .6+i*.68
    box(x,0,1.46,132,0,y,white)
    const seats = [0xd9544f,0x3e8aca,0xf5c039,0xe4614c,0xf5c039,0x3e8aca,0xd9544f]
    seats.forEach((color,j)=>box(x,18.8*(j-3),1.2,17.7,y,.48,color))
  }
  for(let i=0;i<10;i++) box(-14,-59+i*13,6.3,7,0,6,shadow)
  for(let i=0;i<5;i++){
    box(-7,-28+14*i,1,1,9.4,7,white)
    box(0,-28+14*i,21,1,15.5,.95,white)
  }
  box(0,0,27,62,16.4,.85,white)
  panels(0,0,25,60,17.25)

  flush('Athletics')
  buildPool(box, solid, rectangle)
  flush('Swimming pools')

  // The residence halls have a gap between parallel wings and two stair cores.
  function hall(x,z,length,angle,color=0xe0b472,levels=7,roofVariant=-1) {
    place(x,z,angle)
    const h = 3.25*levels+1
    const half = length/2
    for(const sign of [-1,1]){
      const wall = sign*14
      box(0,sign*9,length,10,0,h,color)
      box(0,sign*9,length-1,9,h,.28,roof)
      box(0,sign*13.8,length,.58,h,.58,white)
      if (roofVariant>=0) {
        finishes.deck(frame,0,sign*9,h+.28,length-1,9,roofVariant+sign*.35)
        roofFittings(box,length,sign,h+.28,roofVariant)
      }
      facade([half*sign,wall],[-half*sign,wall],h,levels,
        {fin:cream,band:color,spacing:4.3,inset:1.1})
      box(0,sign*4,length-2,.28,.4,h-1.65,shadow)
      for(let j=0;j<levels;j++) box(0,sign*3.85,length-1,.69,j*3.25,.81,cream)
      if (roofVariant<0) for(let j=-1;j<=1;j++) box(j*length*.28,sign*9,.61,.61,h+.28,.8,concrete)
      const core = sign*(half-9)
      box(core,0,6.9,8.5,0,h+.33,cream)
      box(core,0,7.8,9,h+.33,1.45,concrete)
      box(core,0,8.2,9.5,h+1.78,.25,white)
    }
  }
  // Mingde
  const mingdeHalls=[[824,1219],[763,1261],[828,1280],[834,1341],[773,1348],
    [840,1397],[777,1402],[845,1454],[781,1458]]
  mingdeHalls.forEach(([x,z],i)=>hall(x,z,50,-.085,undefined,7,i))
  place(695,1294,-.07)
  block([[0,0],[40,0],[40,13],[21,13],[21,30],[40,30],[40,43],[0,43]],14,3,{fin:white})
  place(638,1357,-.76)
  block(rectangle(-52,-17,104,34),15,3,{fin:cream,spacing:5.6,color:rust})
  panels(0,0,70,13,15)
  for (const x of [-27,27]) box(x,-19,33,4.5,4.6,.58,cream)
  place(0,0)
  block([[728,1557],[788,1501],[873,1493],[876,1531],[802,1543],[750,1579]],
    13,3,{color:0xd7a568,spacing:6})
  const lobby = arc(796,1541,15,0,pi*2,24).slice(0,-1)
  solid(lobby,14.4,glass,silver)
  for(const h of [4.4,8.8,13.9]) solid(lobby.map(([x,z])=>[x+(x-796)*.04,z+(z-1541)*.04]),.4,cream,white,[],h)
  panels(827,1518,47,16,13)
  place(769,1540,-.7)
  panels(-3,0,35,16,13)
  flush('Mingde')

  // Gezhi and the staff apartments
  for(const [x,z] of [[465,1528],[519,1476]]){
    place(x,z,-.76)
    box(0,0,55,7,3,15.5,glass)
    for(let j=-1;j<=1;j++) {
      block(rectangle(j*22-6,-14,12,28),21,6,{color:brick,fin:white,inset:1.1})
    }
  }
  for(let i=-1;i<=1;i++) hall(559+i*18.5,1572+i*19,138,-.755,0xe1b675,8,i+9)
  flush('Gezhi')

  // Shensi and Zhishan
  const shensi = [[810,1766],[736,1817],[834,1817],[780,1866],[877,1873],[818,1918]]
  for(const [x,z] of shensi) hall(x,z,62,-.582,0xcd8064)
  const zhishan = [[1019,1581,78],[931,1592,77],[1033,1645,65],[926,1654,65],
    [1038,1709,65],[956,1715,66],[1045,1779,65],[963,1789,64],[1050,1847,65],[969,1851,65]]
  for(const [x,z,len] of zhishan) hall(x,z,len,-.087)
  for(const [x,z] of [[661,1728],[731,1679],[702,1770],[775,1719]]){
    place(x,z,-.59)
    block(rectangle(-26,-18,52,36),18,4,
      {holes:[rectangle(-12,-6,24,12)],color:rust,top:0x618e96,band:brick})
  }
  place(0,0)
  block([[787,1635],[861,1600],[866,1605],[875,1710],[868,1716],[861,1712],[787,1645]],
    14,3,{fin:brick,spacing:5.2})
  panels(838,1645,40,24,14)
  utilities(857,1673,14,9,14)
  flush('Shensi and Zhishan')
}
