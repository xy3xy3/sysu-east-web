import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const shell = 0xf9cc4c, honey = 0xeeaf3b, tips = 0x645138

// Profile traced in metres from the supplied side and front views. A single
// surface runs from the round belly into the head without a neck seam.
function frogBody() {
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
  const sections = 36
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
  // Project a soft triangular bib on the *front* of the torso. One small
  // texture avoids a second shell flickering over the body in close-up.
  const w = 256, h = 256, data = new Uint8Array(w*h*4)
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const y = .42+1.14*(j+.5)/h
    const t = Math.abs((i+.5)/w-.5)*Math.PI*2/1.34
    const edge = Math.min(y-.646-.13*t**2.7,1.11-.334*t**2.2-y, .985-t)
    const bib = smoothstep(edge,-.006,.006)
    data.set([255,211+44*bib,79+176*bib,255],(j*w+i)*4)
  }
  const map = new T.DataTexture(data,w,h)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.Mesh(g,new T.MeshLambertMaterial({map,vertexColors:true}))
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

// Smooth tapered limbs. Only thirteen rings move; reusable buffers keep
// elbows and knees continuous while reaching for the bars and pedals.
function limb(root, material, arm) {
  const widths = arm ? [.01,.067,.08,.081,.077,.07,.067,.069,.066,.06,.05,.042,.035]
    : [.015,.09,.107,.107,.099,.088,.077,.069,.062,.056,.047,.036,.028]
  const rows = widths.length-1, sides = 10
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
    const shade = new T.Color(arm ? shell : honey).lerp(new T.Color(tips), smoothstep(i,arm?9:10,12))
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
  const skin = new T.MeshLambertMaterial({vertexColors:true})
  function parts(parent, pieces) {
    const mesh = new T.Mesh(mergeGeometries(pieces),skin)
    parent.add(mesh)
    return mesh
  }
  const body = frogBody()
  root.add(body)
  const smile = new T.CatmullRomCurve3([
    new T.Vector3(-.07,1.38,.171),new T.Vector3(0,1.373,.19),new T.Vector3(.07,1.38,.171)
  ])
  parts(body,[
    solid(new T.TubeGeometry(smile,12,.004,6),0x6f4827),
    ...[-1,1].map(s => oval(.017*s,1.405,.173,.003,.004,.003,0xa76f33)),
  ])
  const limbs = [-1,1].map(s => {
    const eye = parts(body,[
      oval(0,0,0,.044,.043,.031,0x80b35d),
      oval(0,0,.026,.023,.024,.01,0x111d17),
      oval(-.007,.009,.035,.005,.005,.002,0xf7fbe8),
    ])
    eye.position.set(.091*s,1.452,.119)
    eye.rotation.y = s*.3
    const hand = parts(root,[
      oval(0,-.019,0,.043,.056,.034,tips),
      oval(-.041*s,-.042,.018,.016,.044,.014,tips).rotateZ(-s*.15),
      ...[-1,0,1].map(i => oval(i*.023,-.07,.012,.015,.042-i*i*.007,.017,tips)),
    ])
    const foot = parts(root,[
      oval(0,-.026,.032,.059,.04,.102,0x927139),
      ...[-1,0,1].map(i => oval(i*.037,-.045,.124,.024,.021,.072-i*i*.01,tips,i*.14)),
    ])
    return {eye,hand,foot,arm:limb(root,skin,true),leg:limb(root,skin,false),s}
  })
  root.traverse(obj => { if (obj.isMesh) obj.receiveShadow = true })

  function update({time=0, speed=0, phase=0, bikePose, firstPerson=false, airborne=false}={}) {
    body.visible = !firstPerson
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
    for (const [i,{eye,hand,foot,arm,leg,s}] of limbs.entries()) {
      eye.scale.y = .1+.9*smoothstep(Math.abs(time%4.3-3.6),.018,.112)
      arm.a.set(s*.138,1.16,0).applyMatrix4(body.matrix)
      leg.a.set(s*.125,.58,0).applyMatrix4(body.matrix)
      if (bikePose) {
        const grip = bikePose.grips[i], pedal = bikePose.pedals[i]
        arm.c.copy(grip)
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
        leg.c.set(.218*s, .066+lift*(.12+.128*sprint), swing*(.25+.108*sprint))
        leg.b.lerpVectors(leg.a,leg.c,.52)
        leg.b.z += .033 + .1*lift
        leg.b.x += s*.024
        arm.c.set(.393*s,.618+.055*Math.abs(swing)+.124*sprint,.077-swing*(.195+.113*sprint))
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
        hand.rotation.set(.3*swing,0,-s*.26)
        foot.rotation.set(.32*lift,.72*s,0)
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
