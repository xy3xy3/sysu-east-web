import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The plinth and figure share a north-facing local frame, front at +Z.
export function buildMonument(scene) {
  const site = new T.Group()
  site.position.set(940, 0, 499)
  site.rotation.y = Math.PI
  site.name = 'Sun Yat-sen monument'
  scene.add(site)
  const parts = []
  const bronze = 0x515c4f, edges = 0x687566, shade = 0x333c35
  const limestone = 0xc1b39c, trim = 0xe6dac5, pale = 0xd6cbb7
  const v = p => new T.Vector3(...p)
  function add(g, tint) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.deleteAttribute('uv')
    const colors = new Float32Array(geo.attributes.position.count * 3)
    const c = new T.Color(tint)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  function batch(material) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    parts.length = 0
    mesh.castShadow = mesh.receiveShadow = true
    site.add(mesh)
    return mesh
  }
  function box(x,y,z,w,h,d,tint,angle=0) {
    add(new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z), tint)
  }
  function oval(x,y,z,w,h,d,tint,angle=0) {
    add(new T.SphereGeometry(1,16,10).scale(w,h,d).rotateZ(angle).translate(x,y,z), tint)
  }
  function stroke(points, radius, tint) {
    const spine = new T.CatmullRomCurve3(points.map(v))
    add(new T.TubeGeometry(spine, 12, radius, 7, false), tint)
  }
  function segment(a,b,r,s,tint) {
    const d = v(b).sub(v(a))
    const geom = new T.CylinderGeometry(s,r,d.length(),18)
    geom.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
    add(geom.translate(...v(a).lerp(v(b),.5).toArray()), tint)
  }

  // A pair of stair flights rises to a balustraded granite terrace.
  box(0,.06,0,18,.12,16,pale)
  for (let i=-4;i<=4;i++) {
    box(i*2,.123,0,.018,.01,16,limestone)
    box(0,.123,i*2,18,.01,.018,limestone)
  }
  box(0,.73,0,9.4,1.27,6.3,limestone)
  box(0,1.36,0,9.65,.21,6.52,trim)
  for (const side of [-1,1]) {
    for (let j=0; j<9; j++) {
      const h = .26 + .15*j
      const z = side*(6.28-j*.37)
      box(0,h/2,z,5.8,h,.38,limestone)
      box(0,h,z,5.86,.05,.42,trim)
    }
    for (const sign of [-1,1]) {
      const x = 3.11*sign
      box(x,1.08,4.84*side,.33,.8,3.75,pale,side*.38)
      box(x,1.55,4.84*side,.41,.14,3.8,trim,side*.38)
      for (let j=0;j<6;j++) box(x,.52+.117*j,side*(6.28-.57*j),.39,.91+.24*j,.62,pale)
      for (const [k,h] of [[3.05,1.45],[6.4,.12]]) {
        box(x,h+.6,side*k,.48,1.2,.48,pale)
        box(x,h+1.17,side*k,.56,.12,.56,trim)
        oval(x,h+1.3,side*k,.22,.16,.22,limestone)
      }
      box(sign*3.89,2.01,side*3.05,1.55,.75,.25,pale)
      box(sign*3.89,2.39,side*3.05,1.55,.13,.38,trim)
    }
    for (let j=-2;j<=2;j++) {
      box(side*4.5,1.98,j*1.45,.36,1.18,.36,pale)
      box(side*4.5,2.55,j*1.45,.45,.12,.45,trim)
      oval(side*4.5,2.65,j*1.45,.16,.13,.16,limestone)
    }
    box(side*4.5,1.85,0,.23,.68,6,pale)
    box(side*4.5,2.37,0,.29,.13,6,trim)
  }
  let top = 1.465
  for (const [w,h,c] of [[4,.2,limestone],[3.75,.19,trim],[3.38,.14,pale],[3.1,.23,limestone],
    [3.18,.12,trim],[2.85,1.96,pale],[3.08,.11,limestone],[3.25,.15,trim],[3.07,.14,pale],
    [2.7,.1,limestone],[2.06,.17,shade]]) {
    box(0,top+h/2,0,w,h,w,c)
    top += h
  }
  for (const s of [-1,1]) {
    box(s*1.31,3.32,1.43,.07,1.84,.06,trim)
    box(0,3.32+s*.87,1.43,2.6,.06,.06,trim)
  }
  batch(new T.MeshLambertMaterial({vertexColors:true}))

  // Horizontal contours: height, half-width, half-depth, Z centre, X centre.
  function loft(rings, tint, gap=0) {
    const pos=[], idx=[], n=32
    rings.forEach(([y,w,d,z=0,x=0],k) => {
      for (let j=0;j<=n;j++) {
        const a=gap+j/n*(Math.PI*2-2*gap)
        pos.push(x+w*Math.sin(a),y,z+d*Math.cos(a))
        const i = k*(n+1)+j
        if (k && j) idx.push(i-n-2,i-n-1,i,i-n-2,i,i-1)
      }
    })
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(g,tint)
  }
  for (const s of [-1,1]) {
    const x=s*.093
    oval(x,.05,.042,.076,.056,.151,shade)
    box(x,.017,.044,.14,.03,.24,shade)
    loft([[.073,.078,.085,0,x],[.13,.076,.082,-.014,x],[.17,.071,.073,.01,x],
      [.38,.074,.079,0,x],[.52,.079,.093,.014,x],[.64,.091,.096,0,x],
      [.97,.102,.127,0,x]],bronze)
    stroke([[x,.1,.084],[x,.5,.108],[x,.93,.115]],.005,edges)
  }
  loft([[.86,.19,.14],[1.05,.186,.133],[1.26,.18,.146],[1.47,.225,.146],
    [1.54,.202,.121],[1.57,.084,.09]],bronze)
  loft([[.54,.312,.213,-.03],[.57,.311,.211,-.03],[.92,.235,.177],
    [1.18,.202,.161],[1.46,.25,.169],[1.51,.263,.139],[1.57,.108,.112]],bronze,.56)
  for (const s of [-1,1]) {
    stroke([[.161*s,.54,.15],[.116*s,.93,.151],[.081*s,1.25,.16],
      [.144*s,1.425,.135],[.081*s,1.553,.096]],.015,edges)
    stroke([[s*.074,1.545,.096],[s*.108,1.45,.166],[0,1.206,.16]],.014,edges)
    stroke([[.16*s,1.07,.121],[.205*s,1.086,.062]],.013,edges)
  }
  for(let i=0;i<5;i++) oval(0,1.012+i*.055,.15,.011,.011,.008,edges)
  segment([0,1.48,0],[0,1.66,0],.083,.072,bronze)
  segment([0,1.524,0],[0,1.564,0],.113,.088,edges)
  oval(0,1.494,.128,.035,.043,.024,shade)
  stroke([[0,1.48,.127],[0,1.39,.149],[0,1.277,.155]],.021,shade)

  // Bent left elbow at the waist and the open right hand.
  for (const s of [-1,1]) {
    const shoulder=[s*.213,1.462,0]
    const elbow=s<0?[-.31,1.221,.117]:[.371,1.245,-.048]
    const cuff=s<0?[-.368,1.114,.344]:[.244,1.066,.062]
    oval(...shoulder,.085,.089,.102,bronze)
    segment(shoulder,elbow,.093,.073,bronze)
    oval(...elbow,.077,.084,.08,bronze)
    segment(elbow,cuff,.083,.054,bronze)
    segment(v(cuff).lerp(v(elbow),.09).toArray(),cuff,.064,.066,edges)
  }
  oval(.225,1.041,.074,.044,.071,.052,bronze,-.27)
  oval(-.37,1.09,.387,.052,.032,.071,bronze)
  for (let i=0;i<4;i++) {
    const x=-.405+i*.023
    stroke([[x,1.09,.401],[x,1.073,.456],[x,1.049,.484-.008*Math.abs(1-i)]],.012,edges)
    stroke([[.237-i*.009,1.051,.106],[.217-i*.009,1.003,.114],[.20-i*.009,.99,.11]],.011,bronze)
  }
  stroke([[-.342,1.108,.37],[-.31,1.094,.414],[-.298,1.073,.422]],.017,bronze)

  loft([[1.581,.032,.055,.048],[1.6,.064,.088,.026],[1.647,.089,.103,.006],
    [1.696,.098,.11,.005],[1.737,.096,.11],[1.776,.092,.109],
    [1.814,.081,.094,-.004],[1.842,.058,.066,-.005],[1.852,.001,.001]],bronze)
  oval(0,1.79,-.028,.102,.081,.106,shade)
  for(const s of [-1,1]) {
    oval(s*.098,1.687,-.002,.018,.041,.024,bronze,s*.09)
    oval(s*.04,1.707,.106,.023,.006,.007,shade)
    stroke([[s*.012,1.72,.113],[s*.04,1.726,.107],[s*.073,1.718,.08]],.008,edges)
    oval(.023*s,1.653,.116,.032,.009,.009,shade,-s*.25)
    oval(.096*s,1.753,-.008,.009,.037,.049,shade)
  }
  segment([0,1.72,.104],[0,1.67,.135],.01,.016,bronze)
  oval(0,1.669,.128,.022,.011,.013,edges)
  oval(0,1.637,.116,.03,.004,.004,shade)
  const statue = batch(new T.MeshStandardMaterial({
    vertexColors:true, roughness:.49, metalness:.22, side:T.DoubleSide,
  }))
  statue.scale.setScalar(2.05)
  statue.position.y=top
}
