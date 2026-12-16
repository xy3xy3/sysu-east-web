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

// Lambert materials can share this varying without changing the light, fog, or shadow pipeline.
function sitePosition(shader) {
  shader.vertexShader = 'varying vec3 vSite;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    vec4 site = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      site = instanceMatrix * site;
    #endif
    vSite = (modelMatrix * site).xyz;
  `)
}

const waterMotion = new WeakMap()
function animateWater(renderer) {
  if (!waterMotion.has(renderer)) {
    const gl = renderer.getContext()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    waterMotion.set(renderer, !debug || !/swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)))
  }
  return waterMotion.get(renderer)
}

// A single opaque Lambert draw for all water. Campus water samples the shared
// planar reflection; the exterior river only uses the procedural sky sheen.
export function waterSurface(material, { river = false, reflection = null } = {}) {
  const time = { value: 0 }
  const flow = { value: river ? 0.7 : 1 }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const start = performance.now()
  material.userData.campusWater = true
  material.customProgramCacheKey = () => reflection ? 'campus-water-mirror' : 'campus-water-sheen'
  material.onBeforeRender = renderer => {
    time.value = !reduced.matches && animateWater(renderer) ? (performance.now() - start) * 0.001 : 0
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.waterTime = time
    shader.uniforms.waterFlow = flow
    sitePosition(shader)
    if (reflection) {
      shader.uniforms.waterMirror = reflection.sampler
      shader.uniforms.waterMirrorMatrix = reflection.matrix
      shader.uniforms.waterMirrorAmount = reflection.amount
      shader.uniforms.waterMirrorSky = reflection.sky
      shader.vertexShader = 'uniform mat4 waterMirrorMatrix; varying vec4 vMirror;\n' +
        shader.vertexShader.replace('vSite = (modelMatrix * site).xyz;', `
          vSite = (modelMatrix * site).xyz;
          vMirror = waterMirrorMatrix * vec4(vSite,1.);
        `)
    }
    shader.fragmentShader = (reflection ? 'uniform sampler2D waterMirror; uniform float waterMirrorAmount; uniform vec3 waterMirrorSky; varying vec4 vMirror;\n' : '') +
      'uniform float waterTime, waterFlow; varying vec3 vSite;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 p = vSite.xz * waterFlow;
        float drift = sin(dot(p,vec2(.091,-.125))-waterTime*.22);
        vec3 phase = vec3(dot(p,vec2(.82,.42)),dot(p,vec2(-.29,1.87)),dot(p,vec2(1.98,-2.64)))
          + waterTime*vec3(-.83,.61,-1.15) + drift*vec3(1.48,-1.13,.46);
        // Fade frequencies as they become subpixel instead of making the river sparkle.
        vec3 ripple = cos(phase) * (1.-smoothstep(vec3(.68),vec3(2.35),fwidth(phase)));
        vec3 viewDelta = cameraPosition - vSite;
        float micro = 1.-smoothstep(8100.,193600.,dot(viewDelta,viewDelta));
        float normalStrength = (.37+.63*micro)*(.61+.39*step(.9,waterFlow));
        vec3 wN = normalize(vec3(dot(ripple,vec3(.046,-.025,.021))*normalStrength,1.,
          dot(ripple,vec3(.028,.058,-.031))*normalStrength));
        vec3 v = normalize(viewDelta);
        vec3 reflected = reflect(-v,wN);
        float grazing = 1.-clamp(dot(v,wN),0.,1.);
        float skyMask = smoothstep(.08,.72,reflected.y);
        vec3 reflectedSky = mix(vec3(.069,.103,.096),vec3(.27,.37,.46),skyMask);
        float lambertLuma = dot(outgoingLight,vec3(.2126,.7152,.0722));
        vec3 body = mix(outgoingLight,vec3(lambertLuma),.46)*vec3(.49,.49,.42);
        // The baked shoreline tone also moderates sky sheen at the bank.
        float shore = smoothstep(.076,.205,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
        float fresnel = (.105+.72*grazing*grazing) * (.48+.52*shore);
        float light = min(1.,dot(reflectedLight.directDiffuse,vec3(2.6)));
        outgoingLight = mix(body,reflectedSky,fresnel*(.53+.47*light));
        ${reflection ? `
          if (waterMirrorAmount > 0. && vMirror.w > .001) {
            vec2 mirrorUV = vMirror.xy / vMirror.w;
            float edge = min(min(mirrorUV.x,mirrorUV.y),min(1.-mirrorUV.x,1.-mirrorUV.y));
            float usable = smoothstep(.012,.093,edge);
            vec2 jitter = vec2(wN.x,wN.z) * mix(.057,.093,grazing);
            vec4 mirrored = texture2D(waterMirror,clamp(mirrorUV+jitter,.002,.998));
            // Only reflected geometry writes alpha here; procedural sky and its
            // color stay continuous past the edges of the offscreen texture.
            vec3 sceneTone = clamp(mirrored.rgb/max(mirrored.a,.001)/max(waterMirrorSky,vec3(.06)),.15,1.35);
            float mirrorStrength = (.55+.42*grazing*grazing)*usable*mirrored.a;
            outgoingLight *= mix(vec3(1.),sceneTone,mirrorStrength);
          }
        ` : ''}
        #if NUM_DIR_LIGHTS > 0
          float sun = smoothstep(.943,.997,dot(mat3(viewMatrix)*reflected,directionalLights[0].direction));
          outgoingLight += vec3(.17,.147,.105)*sun*sun*light;
        #endif
        #include <opaque_fragment>
      `)
  }
  return material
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
  const assigned = new Set()
  scene.traverse(obj => {
    const mat = obj.material
    if (!mat?.isMeshLambertMaterial || mat.map || mat.transparent || mat.userData.campusWater || assigned.has(mat)) return
    assigned.add(mat)
    mat.onBeforeCompile = shader => {
      shader.uniforms.grain = {value:noise}
      sitePosition(shader)
      shader.fragmentShader = 'uniform sampler2D grain; varying vec3 vSite;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uvSite = vSite.xz + vec2(.61,.87)*vSite.y;
        float fine = texture2D(grain,uvSite*.042).r-.5;
        float wide = texture2D(grain,uvSite*.001).r-.5;
        vec3 base = diffuseColor.rgb;
        bool grass = base.g > base.r*1.24 && base.g > base.b*1.35;
        if(grass) outgoingLight *= vec3(.72,.78,.69) * (1.+wide*.38+fine*.32);
        else outgoingLight *= 1.+wide*.07+fine*.18;
        // Darken lower vertical walls and recessed undersides without another shadow map.
        float up = dot(normal,viewMatrix[1].xyz);
        float foot = (1.-smoothstep(-.25,2.9,vSite.y))*(1.-smoothstep(.08,.73,abs(up)));
        float soffit = smoothstep(.12,.82,-up);
        outgoingLight *= 1.-.19*foot-.09*soffit;
        if(base.b>base.r*1.4 && base.b>base.g && abs(up)<.2) {
          vec3 n = inverseTransformDirection(normal,viewMatrix);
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
