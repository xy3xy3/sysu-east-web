import * as T from 'three'


export function canopy(compact) {
  let seed = 127
  const random = () => (seed = seed*16807%2147483647)/2147483647

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#838383'
  ctx.fillRect(0,0,256,256)
  for (let j=0; j<360; j++) {
    const x = random()*256, y = random()*256
    const value = 100+random()*100
    for (let k=0; k<42; k++) {
      const c = Math.floor(value + random()*55)
      ctx.fillStyle = 'rgb('+c+','+c+','+c+')'
      ctx.beginPath()
      ctx.ellipse(x+(random()+random()-1)*34,y+(random()+random()-1)*34,6,3,random()*Math.PI,0,Math.PI*2)
      ctx.fill()
    }
  }
  // A closed silhouette avoids alpha-test shimmer and overlapping leaf cards.
  const geometry = new T.SphereGeometry(1, compact ? 6 : 9, compact ? 4 : 6)
  const {position} = geometry.attributes
  const colors = []
  const p = new T.Vector3()
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(position,i)
    const n = Math.sin(33*p.x+19*p.y+17*p.z)
    const shade = (0.72 + 0.42*p.y) * (1+n*0.24)
    colors.push(shade,shade,shade)
    p.multiplyScalar(1+0.19*n)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(3,2)
  const material = new T.MeshLambertMaterial({map,vertexColors:true})
  return {geometry,material}
}

// Project grain in world coordinates so it stays fixed when the camera moves.
export function surfaces(scene) {
  const data = new Uint8Array(256*256)
  for (let i=0;i<data.length;i++) data[i] = 128 + 127*Math.sin(i*i*17.17)
  const noise = new T.DataTexture(data,256,256,T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipMapLinearFilter
  noise.generateMipmaps = noise.needsUpdate = true
  scene.traverse(obj => {
    const mat = obj.material
    if (!mat?.isMeshLambertMaterial || mat.map || mat.transparent) return
    mat.onBeforeCompile = shader => {
      shader.uniforms.grain = {value:noise}
      shader.vertexShader = 'varying vec3 vSite;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 site = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          site = instanceMatrix * site;
        #endif
        vSite = (modelMatrix * site).xyz;
      `)
      shader.fragmentShader = 'uniform sampler2D grain; varying vec3 vSite;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uvSite = vSite.xz + vec2(.61,.87)*vSite.y;
        float fine = texture2D(grain,uvSite*.042).r-.5;
        float wide = texture2D(grain,uvSite*.001).r-.5;
        vec3 base = diffuseColor.rgb;
        bool grass = base.g > base.r*1.24 && base.g > base.b*1.35;
        if(grass) outgoingLight *= vec3(.72,.78,.69) * (1.+wide*.38+fine*.32);
        else outgoingLight *= 1.+wide*.07+fine*.18;
        vec3 n = inverseTransformDirection(normal,viewMatrix);
        if(base.b>base.r*1.4 && base.b>base.g && abs(n.y)<.2) {
          vec3 ray = reflect(normalize(vSite-cameraPosition),n);
          float sky = smoothstep(-.12,.2,ray.y+.05*wide);
          outgoingLight = mix(outgoingLight, mix(vec3(.03,.065,.06),vec3(.46,.63,.73),sky),.29);
        }
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight,vec3(.21,.72,.07))),.14);
        #include <opaque_fragment>
      `)
    }
  })
}
