import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// +Z points forward. Each rigid part is one draw; the hands and feet use the
// same local anchors as the handlebar and crank, even at full steering lock.
export function createCampusBike() {
  const group = new T.Group()
  group.name = '校园小蓝车'
  const dark = 0x233242, rubber = 0x162534, alloy = 0x9bafbf
  const blue = 0x008bf3, white = 0xe8f2f3, ice = 0x74d9ff, amber = 0xffab3c
  const radius = .33, steeringZ = .46
  const sides = [-1, 1]
  const v = (x, y, z) => new T.Vector3(x, y, z)
  const paint = new T.MeshLambertMaterial({vertexColors: true})
  const parts = []
  function add(geo, tint) {
    geo.deleteAttribute('uv')
    const colors = new Float32Array(geo.attributes.position.count * 3)
    const c = new T.Color(tint)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  function batch(name, parent = group) {
    const mesh = new T.Mesh(mergeGeometries(parts), paint)
    parts.length = 0
    mesh.name = name
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function box(x, y, z, w, h, d, tint, angle = 0) {
    add(new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z), tint)
  }
  function bar(a, b, r, tint, n = 8) {
    const from = v(...a), delta = v(...b).sub(from)
    const tube = new T.CylinderGeometry(r,r,delta.length(),n)
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),delta.clone().normalize()))
    add(tube.translate(...from.addScaledVector(delta,.5).toArray()), tint)
  }
  function bend(points, r, tint, segments = 10) {
    const path = new T.CatmullRomCurve3(points.map(p => v(...p)))
    add(new T.TubeGeometry(path,segments,r,6,false),tint)
  }
  function ring(r, thickness, tint, n = 32) {
    add(new T.TorusGeometry(r,thickness,8,n).rotateY(Math.PI/2),tint)
  }

  // Step-through frame, saddle, chain guard, rear mudguard and smart lock.
  bend([[0,.3,0],[0,.315,.097],[0,.355,.17],[0,.388,.2]],.042,white,6)
  bar([0,.386,.198],[0,.604,.392],.043,blue)
  bar([0,.602,.39],[0,.68,.46],.042,white)
  bar([0,.56,.353],[0,.574,.365],.044,ice)
  bar([0,.3,0],[0,.705,-.146],.031,white)
  bar([0,.67,-.134],[0,.82,-.19],.021,alloy)
  bar([0,.68,-.138],[0,.726,-.155],.033,dark)
  add(new T.SphereGeometry(1,14,8).scale(.103,.043,.148).translate(0,.817,-.19),rubber)
  bar([0,.627,.46],[0,.782,.46],.041,white)
  for (const s of sides) {
    bar([s*.06,.33,-.54],[0,.30,0],.017,white)
    bar([s*.06,.33,-.54],[0,.656,-.13],.015,white)
    bar([s*.06,.33,-.54],[s*.032,.49,-.854],.007,alloy)
  }
  box(-.079,.317,-.27,.028,.128,.54,white,.058)
  bar([-.094,.3,0],[-.061,.3,0],.098,blue,20)
  box(-.094,.34,-.31,.004,.018,.35,blue,.058)
  bar([-.094,.33,-.54],[-.06,.33,-.54],.064,white,14)
  add(new T.TorusGeometry(.35,.017,6,24,2.98)
    .scale(1,1,2.45).rotateZ(-.4).rotateY(Math.PI/2).translate(0,radius,-.54),blue)
  box(0,.553,-.268,.147,.119,.088,dark,-.78)
  box(0,.606,-.28,.093,.018,.066,alloy,-.78)
  box(0,.498,-.854,.086,.048,.029,0xf7463a,-.55)
  batch('车架')

  // Front assembly, modelled relative to the steering axis.
  const fork = new T.Group()
  fork.position.z = steeringZ
  group.add(fork)
  for (const s of sides) {
    bend([[s*.052,radius,.08],[s*.046,.455,.032],[s*.04,.668,0],[0,.718,0]],.017,white)
    bend([[0,.99,0],[s*.131,1.035,-.023],[s*.214,1.05,-.107]],.014,alloy)
    bar([s*.202,1.05,-.104],[s*.327,1.05,-.134],.021,rubber)
    bar([s*.188,1.037,-.081],[s*.301,1.025,-.068],.007,dark)
    bend([[s*.19,1.04,-.08],[s*.119,.945,.024],[0,.828,0]],.004,rubber,6)
  }
  bar([0,.766,0],[0,.996,0],.022,alloy)
  box(0,.991,0,.103,.059,.084,dark,-.28)
  box(0,1.02,-.011,.072,.005,.054,ice,-.28)
  box(0,.788,.054,.071,.039,.12,blue)
  // An open, tapered basket leaves the road visible in first person.
  box(0,.724,.222,.348,.017,.245,dark)
  for (const s of sides) {
    for (let i=-3;i<=3;i++) {
      bar([i*.056,.724,.222+s*.12],[i*.066,.941,.222+s*.147],.004,dark,4)
      if (Math.abs(i)<3) bar([s*.169,.724,.222+i*.039],[s*.198,.941,.222+i*.049],.004,dark,4)
    }
    for (const [y,w,d] of [[.823,.185,.133],[.94,.201,.148]]) {
      box(0,y,.222+s*d,w*2,.013,.011,dark)
      box(s*w,y,.222,.011,.013,d*2,dark)
    }
  }
  box(0,.828,.362,.147,.081,.017,blue,.13)
  box(0,.828,.372,.079,.024,.005,white,.13)
  batch('车把与车篮',fork)

  ring(.302,.028,blue)
  ring(.268,.012,alloy)
  bar([-.046,0,0],[.046,0,0],.042,dark,12)
  for (let i=0;i<16;i++) {
    const a = Math.PI*i/8
    bar([i%2 ? .024 : -.024,0,0],[0,.27*Math.cos(a),.27*Math.sin(a)],.0028,alloy,4)
  }
  box(0,.191,0,.016,.073,.026,amber)
  const rear = batch('后轮')
  rear.position.set(0,radius,-.54)
  const front = rear.clone()
  front.name = '前轮'
  front.position.z = .54-steeringZ
  fork.add(front)

  for (const s of sides) bar([s*.11,0,0],[s*.11,s*.155,0],.013,dark)
  bar([-.121,0,0],[.121,0,0],.02,alloy)
  const crank = batch('曲柄')
  crank.position.y = .30
  const pedals = sides.map(s => {
    box(0,0,0,.094,.022,.074,rubber)
    box(0,0,-.037,.064,.011,.004,amber)
    return batch(s < 0 ? '右踏板' : '左踏板')
  })

  const handles = sides.map(s => v(s*.27,1.05,.34-steeringZ))
  const pose = {
    saddle: v(0,.86,-.19),
    grips: handles.map(p => p.clone()),
    pedals: pedals.map(p => p.position),
  }
  function update({distance = 0, phase = 0, steer = 0}) {
    fork.rotation.y = steer
    front.rotation.x = rear.rotation.x = distance/radius
    crank.rotation.x = phase
    // Keep pedal platforms level, unlike the crank arms.
    for (let i=0;i<2;i++) {
      pose.grips[i].copy(handles[i]).applyQuaternion(fork.quaternion).add(fork.position)
      pose.pedals[i].set(sides[i]*.155,sides[i]*.155,0).applyQuaternion(crank.quaternion).add(crank.position)
    }
  }
  update({})
  return {group,pose,update}
}
