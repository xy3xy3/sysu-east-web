import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const shell = 0xf8d060, honey = 0xeab03c, tips = 0x736c45

// Profile traced in metres from the supplied side and front views. A single
// surface runs from the round belly into the head without a neck seam.
function frogBody(sharedSkin) {
  // height, half width, back, front
  const rings = [
    [.425,.001,-.025,-.023], [.44,.134,-.131,.09], [.49,.246,-.219,.192],
    [.58,.299,-.272,.247], [.69,.338,-.29,.29], [.8,.349,-.291,.317],
    [.91,.324,-.277,.297], [1.02,.295,-.253,.245], [1.117,.253,-.224,.193],
    [1.207,.208,-.194,.148], [1.284,.18,-.155,.142], [1.334,.168,-.13,.172],
    [1.368,.161,-.116,.192], [1.383,.158,-.11,.185], [1.421,.15,-.096,.163],
    [1.463,.138,-.076,.145], [1.502,.115,-.053,.122], [1.533,.087,-.03,.098],
    [1.554,.051,.002,.069], [1.56,.001,.034,.036],
  ]
  // In eye view, keep the same hip and belly contour below the shoulders.
  // Round the top away from the camera rather than exposing a cut cross-section.
  if (sharedSkin) rings.splice(9, rings.length,
    [1.134,.228,-.207,.147], [1.152,.162,-.164,.068], [1.16,.001,-.072,-.07])
  const sections = 48
  const g = new T.PlaneGeometry(1, 1, sections, rings.length - 1)
  const { position, uv } = g.attributes
  const colors = []
  for (let j=0; j<rings.length; j++) {
    const [y,r,back,front] = rings[rings.length-1-j]
    const color = new T.Color(0xedcca4).lerp(new T.Color(0xfffee9),smoothstep(y,.43,1.35))
    for (let i=0; i<=sections; i++) {
      const t = i/sections, a = (t-.5)*Math.PI*2
      const k = j*(sections+1)+i
      position.setXYZ(k, r*Math.sin(a), y, lerp(back,front,(1+Math.cos(a))*.5))
      uv.setXY(k,t,(y-.42)/1.14)
      colors.push(color.r,color.g,color.b)
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let k=0;k<n.count;k+=sections+1) {
    // Share the outward normal across the UV seam at the back.
    const v = new T.Vector3().fromBufferAttribute(n,k)
      .add(new T.Vector3().fromBufferAttribute(n,k+sections)).normalize()
    n.setXYZ(k,v.x,v.y,v.z)
    n.setXYZ(k+sections,v.x,v.y,v.z)
  }
  if (sharedSkin) return new T.Mesh(g,sharedSkin)
  // Project a soft triangular bib on the *front* of the torso. One small
  // texture avoids a second shell flickering over the body in close-up.
  const w = 256, h = 256, data = new Uint8Array(w*h*4)
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const y = .42+1.14*(j+.5)/h
    const t = Math.abs((i+.5)/w-.5)*Math.PI*2/1.34
    const edge = Math.min(y-.646-.13*t**2.7,1.11-.334*t**2.2-y, .985-t)
    const bib = smoothstep(edge,-.009,.009)
    data.set([248+7*bib,208+45*bib,96+146*bib,255],(j*w+i)*4)
  }
  const map = new T.DataTexture(data,w,h)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.Mesh(g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.78}))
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
function palm(s, grip) {
  const fingers = [
    oval(0,-.024,.004,.051,.052,.034,tips),
    digit([[-s*.028,-.012,0],[-s*.055,-.028,.012],[-s*.064,-.041,.035],
      [-s*.057,-.047,grip ? .05 : .058]],.015,tips),
  ]
  for (let i=0;i<4;i++) {
    const x = s*(i-1.5)*.023, length = [.112,.12,.111,.097][i]
    fingers.push(digit(grip
      ? [[x,-.043,.013],[x,-.063,.039],[x,-.079,.027],[x,-.072,-.004]]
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
    p.setXYZ(i,p.getX(i)*lerp(.049,.078,t),height*(1+p.getY(i))-.066,.051+z*.115)
  }
  sole.computeVertexNormals()
  const pieces = [solid(sole,tips)]
  for (let i=-1;i<=1;i++) {
    const x = i*s*.041
    pieces.push(digit([[x*.72,-.04,.091],[x,-.042,.138],
      [x*1.2,-.042,.174-.012*i*i],[x*1.26,-.042,.205-.018*i*i]],.021,tips))
  }
  return mergeGeometries(pieces)
}

// Smooth tapered limbs. Only thirteen rings move; reusable buffers keep
// elbows and knees continuous while reaching for the bars and pedals.
function limb(root, material, arm) {
  const widths = arm ? [.01,.067,.08,.081,.077,.07,.067,.069,.066,.06,.05,.042,.035]
    : [.015,.09,.107,.107,.099,.088,.077,.069,.062,.056,.047,.036,.028]
  const rows = widths.length-1, sides = 14
  const g = new T.PlaneGeometry(1,1,sides,rows)
  const p = g.attributes.position.setUsage(T.DynamicDrawUsage)
  const n = g.attributes.normal.setUsage(T.DynamicDrawUsage)
  const colors = []
  const angles = Array.from({length:sides+1}, (_,i) => i/sides*Math.PI*2)
  const cos = angles.map(Math.cos), sin = angles.map(Math.sin)
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const axis = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3()
  const normal = new T.Vector3(), blended = new T.Vector3()
  const mid = new T.Vector3(), start = new T.Vector3(), end = new T.Vector3()
  for (let i=0;i<=rows;i++) {
    const shade = new T.Color(arm ? shell : honey).lerp(new T.Color(tips), smoothstep(i,arm?7:8,11))
    for (let j=0;j<=sides;j++) colors.push(shade.r,shade.g,shade.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  const mesh = new T.Mesh(g,material)
  mesh.frustumCulled = false
  root.add(mesh)
  function bend() {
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
          blended.set(start.x+r*x,start.y+r*y-a.y+(arm ? .2 : -.23),1.24*(start.z+r*z-a.z)).normalize()
          normal.lerp(blended,1-smoothstep(i,2,6)).normalize()
        }
        n.setXYZ(k,normal.x,normal.y,normal.z)
      }
    }
    p.needsUpdate = n.needsUpdate = true
  }
  return {a,b,c,bend}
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
  const body = frogBody()
  const torso = frogBody(body.material)
  body.name = 'fullBody'
  torso.name = 'torso'
  // Compensate for looking down a wide-angle lens: preserve the bib and
  // shoulders, but leave room above the belly silhouette for the knees.
  torso.geometry.scale(1,1,.84).translate(0,0,-.018)
  torso.matrixAutoUpdate = false
  root.add(body,torso)
  const smile = new T.CatmullRomCurve3([
    new T.Vector3(-.07,1.38,.171),new T.Vector3(0,1.373,.19),new T.Vector3(.07,1.38,.171)
  ])
  parts(body,[
    solid(new T.TubeGeometry(smile,12,.004,6),0x6f4827),
    ...[-1,1].map(s => oval(.017*s,1.405,.173,.003,.004,.003,0xa76f33)),
  ])
  const limbs = [-1,1].map(s => {
    const eye = parts(body,[
      oval(0,0,0,.044,.043,.031,0x83cc73),
      oval(0,0,.026,.023,.024,.01,0x111d17),
      oval(-.007,.009,.035,.005,.005,.002,0xf7fbe8),
    ])
    eye.position.set(.091*s,1.452,.119)
    eye.rotation.y = s*.3
    const open = palm(s,false), grip = palm(s,true)
    const hand = new T.Mesh(open,skin), foot = new T.Mesh(webbedFoot(s),skin)
    hand.name = s<0 ? 'rightHand' : 'leftHand'
    foot.name = s<0 ? 'rightFoot' : 'leftFoot'
    root.add(hand,foot)
    return {eye,hand,foot,open,grip,arm:limb(root,skin,true),leg:limb(root,skin,false),s}
  })
  root.traverse(obj => { if (obj.isMesh) obj.receiveShadow = true })

  function update({time=0, speed=0, phase=0, bikePose, firstPerson=false, airborne=false,
    strideForward=1, strideRight=0}={}) {
    body.visible = !firstPerson
    torso.visible = firstPerson
    // Looking along +Z, camera-right is -X. In chase view the root already
    // turns toward the direction of travel.
    const forward = firstPerson ? clamp(strideForward,-1,1) : 1
    const lateral = firstPerson ? -clamp(strideRight,-1,1) : 0
    const stride = clamp(Math.abs(speed)/1.55,0,1)
    const sprint = smoothstep(Math.abs(speed),1.55,4.6)
    const bob = .006*Math.sin(3*time)
    // Pitch about the hips, not about the ground or the axle.
    body.rotation.set(bikePose ? .145 : .09*sprint, 0,
      bikePose ? 0 : -.05*stride*Math.cos(phase))
    if (bikePose) {
      body.position.copy(bikePose.saddle)
      body.position.y -= .022
    } else body.position.set(0, .425+bob+stride*.028*Math.cos(2*phase), 0)
    body.position.y -= .425*Math.cos(body.rotation.x)
    body.position.z -= .425*Math.sin(body.rotation.x)
    body.updateMatrix()
    if (firstPerson) {
      torso.matrix.copy(body.matrix)
      torso.matrixWorldNeedsUpdate = true
    }
    for (const [i,{eye,hand,foot,open,grip,arm,leg,s}] of limbs.entries()) {
      hand.geometry = bikePose ? grip : open
      eye.scale.y = .1+.9*smoothstep(Math.abs(time%4.3-3.6),.018,.112)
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
        leg.b.z += (firstPerson ? .077 : .033) + .1*lift
        leg.b.x += s*.024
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
