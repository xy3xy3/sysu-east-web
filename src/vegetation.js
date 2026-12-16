import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Opaque crown clusters retain the holes in the outline without filling the
// screen with alpha-blended leaves. Both LODs stay inside the original crown.
export function crownGeometry(detailed) {
  const lobes = [
    [0,.15,0,.66,.82,.65],
    [-.48,.02,.22,.46,.52,.46],
    [.49,.03,.16,.47,.59,.44],
    [.01,-.11,-.47,.45,.60,.49],
    [-.10,.48,.26,.43,.52,.44],
    [.36,.45,-.29,.38,.47,.43],
  ]
  const count = detailed ? lobes.length : 4
  const meshes = []
  for (let i = 0; i < count; i++) {
    const [x,y,z,rx,ry,rz] = lobes[i]
    const g = new T.SphereGeometry(1,detailed ? 8 : 5,detailed ? 5 : 3)
    const pos=g.attributes.position
    const n=g.attributes.normal
    const shade=[]
    const p=new T.Vector3()
    const outward=new T.Vector3()
    for (let j=0;j<pos.count;j++) {
      p.fromBufferAttribute(pos,j)
      // Keep each pole and the UV seam at the same 3D position.
      const ripples = Math.sin(p.x*8.1+i*1.6)*Math.cos(p.z*5.9+p.y*8.7)
      const swell = 1 + (detailed ? .115 : .07)*ripples
      pos.setXYZ(j,x+p.x*rx*swell,y+p.y*ry*swell,z+p.z*rz*swell)
      outward.set(p.x/rx,p.y/ry,p.z/rz).normalize()
      n.setXYZ(j,outward.x,outward.y,outward.z)
      const lit = .69 + .28*T.MathUtils.smoothstep(y+p.y*ry,-.6,.9)
      const variation=lit*(1 + .13*ripples + .045*Math.cos(i*3.4))
      shade.push(.96*variation,variation,.93*variation)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(shade,3))
    meshes.push(g)
  }
  const result=mergeGeometries(meshes)
  meshes.forEach(geometry=>geometry.dispose())
  result.computeBoundingSphere()
  return result
}

export function groupVegetation(items, size) {
  const chunks = new Map()
  for (const item of items) {
    const x=Math.floor(item[0]/size), z=Math.floor(item[2]/size), key=`${x}:${z}`
    if (!chunks.has(key)) chunks.set(key,{x:(x+.5)*size,z:(z+.5)*size,items:[]})
    chunks.get(key).items.push(item)
  }
  return chunks.values()
}
