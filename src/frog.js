import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const shell = 0xfad05a, honey = 0xebb13f, tips = 0x675b3a

export const FROG_LAUGH_DURATION = 3.2

// Profile traced in metres from the supplied side and front views. A single
// surface runs from the round belly into the head without a neck seam.
// height, half width, back, front
const profile = [
  [.425,.001,-.025,-.023], [.44,.135,-.131,.09], [.49,.248,-.219,.192],
  [.56,.303,-.268,.251], [.64,.338,-.297,.305], [.72,.357,-.307,.34],
  [.8,.362,-.31,.352], [.88,.349,-.301,.338], [.96,.328,-.28,.302],
  [1.04,.301,-.257,.254], [1.117,.264,-.232,.198], [1.191,.223,-.2,.155],
  [1.249,.197,-.171,.137], [1.289,.181,-.151,.14], [1.334,.169,-.13,.165],
  [1.36,.163,-.119,.187], [1.371,.161,-.114,.192], [1.383,.158,-.11,.185],
  [1.421,.153,-.097,.163], [1.463,.144,-.08,.146], [1.502,.123,-.057,.123],
  [1.533,.094,-.035,.099], [1.553,.053,-.002,.074], [1.56,.001,.034,.036],
]

function frogBody(sharedSkin) {
  const rings = profile.slice()
  // In eye view, keep the same hip and belly contour below the shoulders.
  // Round the top away from the camera rather than exposing a cut cross-section.
  if (sharedSkin) rings.splice(11, rings.length,
    [1.134,.228,-.207,.147], [1.152,.162,-.164,.068], [1.16,.001,-.072,-.07])
  const sections = 40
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
    const edge = Math.min(y-.646-.105*t**2.7,1.12-.324*t**2.2-y, 1.02-t)
    const bib = smoothstep(edge,-.009,.009)
    data.set([250+5*bib,208+39*bib,90+133*bib,255],(j*w+i)*4)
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

// Keep the expression on the curved snout, even when viewed in profile.
// The lips, upper teeth and tongue share one ribbon, updated only while
// opening/closing. No sprite, face texture uploads or extra passes.
function faceDepth(x,y) {
  let i=profile.length-1
  while (profile[i-1][0]>y) i--
  const a=profile[i-1], b=profile[i]
  const t=(y-a[0])/(b[0]-a[0])
  const r=lerp(a[1],b[1],t), back=lerp(a[2],b[2],t), front=lerp(a[3],b[3],t)
  return lerp(back,front,(1+Math.sqrt(Math.max(0,1-(x/r)**2)))*.5)
}

function makeMouth(body,skin) {
  const columns=32
  const shades=[0x6e391d,0x3e1813,0xfff2d8,0xffe7c6,0x210e12,0x260e12,
    0x451a21,0xb05254,0x853535,0x411819,0x794021].map(hex => new T.Color(hex))
  const g=solid(new T.PlaneGeometry(1,1,columns,shades.length-1),0x623711)
  const {position,color}=g.attributes
  const mesh=new T.Mesh(g,skin)
  mesh.name='smile'
  mesh.frustumCulled=false
  body.add(mesh)
  let previous
  const tint=new T.Color(), smile=new T.Color(0x603119)
  const rows=[0,.048,.058,.15,.168,.36,.66,.76,.892,.948,1]
  return amount => {
    const open=Math.round(amount*64)/64
    if (open===previous) return
    previous=open
    for (let i=0;i<=columns;i++) {
      const u=2*i/columns-1, x=u*(.072+.035*open)
      const center=Math.sqrt(1-.997*u*u)
      const top=1.38+(.004+.029*open)*center-.006*center**2
      const height=.008*center+open*(.055*center+.093*center**2)
      rows[3]=.155-(i%4===0 ? .02 : 0)
      rows[4]=rows[3]+.018
      rows[7]=.76+.12*u*u
      for (let j=0;j<rows.length;j++) {
        const k=j*(columns+1)+i, y=top-height*rows[j]
        // The narrow lip ridge would otherwise break through the teeth.
        const z=Math.max(faceDepth(x,y),.195-.035*u*u-.61*Math.max(0,Math.abs(y-1.371)-.022))
        position.setXYZ(k,x,y,z+.0035)
        tint.copy(smile).lerp(shades[j], smoothstep(open,.03,.3))
        color.setXYZ(k,tint.r,tint.g,tint.b)
      }
    }
    g.computeVertexNormals()
    position.needsUpdate=color.needsUpdate=true
  }
}

function eyelid(s) {
  const points=[]
  for (let i=-4;i<=4;i++) {
    const x=.091*s+.01*i, y=1.45-.001*i*i
    points.push(new T.Vector3(x,y,faceDepth(x,y)+.003))
  }
  return solid(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,.006,6),0x382313)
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
  const widths = arm ? [.01,.07,.084,.085,.081,.076,.071,.072,.069,.063,.055,.046,.036]
    : [.015,.095,.115,.121,.116,.108,.099,.09,.08,.068,.054,.038,.029]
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
    const shade = new T.Color(arm ? shell : honey).lerp(new T.Color(tips), smoothstep(i,arm?9:8,12))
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
  const mouth = makeMouth(body,skin)
  const target = new T.Vector3(), wrist = new T.Quaternion(), rotation = new T.Euler()
  const limbs = [-1,1].map(s => {
    const eye = parts(body,[
      oval(0,0,0,.046,.043,.031,0x84be67),
      oval(.001*s,0,.026,.024,.024,.01,0x101913),
      oval(-.007,.009,.035,.0045,.0045,.002,0xf7fbe8),
    ])
    eye.position.set(.094*s,1.452,.119)
    eye.rotation.y = s*.34
    const lid = new T.Mesh(eyelid(s),skin)
    body.add(lid)
    const open = palm(s,false), grip = palm(s,true)
    const hand = new T.Mesh(open,skin), foot = new T.Mesh(webbedFoot(s),skin)
    hand.name = s<0 ? 'rightHand' : 'leftHand'
    foot.name = s<0 ? 'rightFoot' : 'leftFoot'
    root.add(hand,foot)
    return {eye,lid,hand,foot,open,grip,arm:limb(root,skin,true),leg:limb(root,skin,false),s}
  })
  root.traverse(obj => { if (obj.isMesh) obj.receiveShadow = true })

  function update({time=0, speed=0, phase=0, bikePose, firstPerson=false, airborne=false,
    strideForward=1, strideRight=0, laughTime=null}={}) {
    body.visible = !firstPerson
    torso.visible = firstPerson
    // Looking along +Z, camera-right is -X. In chase view the root already
    // turns toward the direction of travel.
    const forward = firstPerson ? clamp(strideForward,-1,1) : 1
    const lateral = firstPerson ? -clamp(strideRight,-1,1) : 0
    const stride = clamp(Math.abs(speed)/1.55,0,1)
    const sprint = smoothstep(Math.abs(speed),1.55,4.6)
    const bob = .006*Math.sin(3*time)
    // Anticipate, throw back, laugh in uneven bursts, then double over.
    // Use elapsed seconds directly: no drift or residual pose after a cancel.
    const t = !bikePose && !airborne && laughTime>0 && laughTime<FROG_LAUGH_DURATION ? laughTime : 0
    const hold = smoothstep(t,0,.34)*(1-smoothstep(t,2.84,FROG_LAUGH_DURATION))
    const laugh = smoothstep(t,.29,.5)*(1-smoothstep(t,2.67,3.02))
    const arch = smoothstep(t,.31,.58)*(1-smoothstep(t,1.64,1.98))
    const fold = smoothstep(t,1.7,2.07)*(1-smoothstep(t,2.55,3.09))
    const windup = smoothstep(t,0,.24)*(1-smoothstep(t,.24,.42))
    const pulse = laugh*(.5-.5*Math.cos(t*16.4+.56*Math.sin(t*7)))
    const bend = .105*windup-.354*arch+.36*fold+.086*pulse
    const squat = .042*windup+.028*arch+.095*fold+.036*pulse
    const roll = laugh*.036*Math.sin(t*6.4)
    if (!firstPerson) mouth(laugh-.28*pulse)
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
      hand.geometry = bikePose ? grip : open
      lid.visible = laugh>.22
      eye.visible = !lid.visible
      eye.scale.y = (.1+.9*smoothstep(Math.abs(time%4.3-3.6),.018,.112))*(1-smoothstep(laugh,0,.27))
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
          const height=.82+.023*s+.025*arch-.039*fold+.019*pulse
          target.set(s*(.174-.032*fold),height,firstPerson ? .272 : .33).applyMatrix4(body.matrix)
          arm.c.lerp(target,hold)
          arm.c.z += .094*Math.sin(hold*Math.PI)
          target.set(s*.373,.885+.018*s+.026*pulse,firstPerson ? .178 : .143).applyMatrix4(body.matrix)
          arm.b.lerp(target,hold)
          wrist.setFromEuler(rotation.set(-.1,.04*s,-1.43*s))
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
