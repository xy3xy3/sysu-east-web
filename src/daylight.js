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
export function waterSurface(material, { river = false, reflection = null, sky = null } = {}) {
  const time = { value: 0 }
  const flow = { value: river ? 0.7 : 1 }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const start = performance.now()
  const skyCube = sky?.isCubeTexture ? sky : null
  material.userData.campusWater = true
  material.customProgramCacheKey = () => 'campus-water-' + (reflection ? 'mirror-' : 'sheen-') + (skyCube ? 'cube' : 'analytic')
  material.onBeforeRender = renderer => {
    time.value = !reduced.matches && animateWater(renderer) ? (performance.now() - start) * 0.001 : 0
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.waterTime = time
    shader.uniforms.waterFlow = flow
    if (skyCube) shader.uniforms.waterSkyCube = {value:skyCube}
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
      (skyCube ? 'uniform samplerCube waterSkyCube;\n' : '') +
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
        ${skyCube ? `
          // Static Three cubemaps have inverted world x, like the visible sky.
          vec3 cloud = textureCube(waterSkyCube,reflected*vec3(-1.,1.,1.)).rgb;
          reflectedSky = mix(reflectedSky,cloud*vec3(.43,.47,.53),.58*smoothstep(-.025,.24,reflected.y));
        ` : ''}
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

// Pack weather, grit, and two masonry masks into one small repeatable texture.
function surfaceAtlas() {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  const hash = (x, y, salt = 0) => {
    let seed = Math.imul(x + 349 + salt, 1597334677) ^ Math.imul(y + 599, 3812015801)
    seed = Math.imul(seed ^ (seed >>> 16), 2246822519)
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296
  }
  const smooth = t => t * t * (3 - 2 * t)
  const mix = (a, b, t) => a + (b - a) * t
  const cloud = (x, y, frequency) => {
    const u = x / size * frequency, v = y / size * frequency
    const ix = Math.floor(u), iy = Math.floor(v), mask = frequency - 1
    const tx = smooth(u - ix), ty = smooth(v - iy)
    const corner = (dx, dy) => hash((ix + dx) & mask, (iy + dy) & mask, frequency)
    return mix(mix(corner(0,0), corner(1,0), tx), mix(corner(0,1), corner(1,1), tx), ty)
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const v = (y + .5) / 16
    const row = Math.floor(v)
    const u = (x + .5) / 16 + .5 * (row & 1)
    const col = Math.floor(u)
    const tx = u - col, ty = v - row
    const edge = Math.min(Math.min(tx, 1 - tx) * 1.65, Math.min(ty, 1 - ty))
    const mortar = 1 - smooth(T.MathUtils.clamp((edge - .04) / .075, 0, 1))
    data[i] = 255 * hash(x, y)
    data[i+1] = 255 * (.54 * cloud(x,y,4) + .31 * cloud(x,y,8) + .15 * cloud(x,y,32))
    data[i+2] = 255 * mortar
    data[i+3] = 255 * hash(col & 7, row, 211)
  }
  // RGBA 128² fits the same base byte count as the former 256² red texture.
  const map = new T.DataTexture(data, size, size, T.RGBAFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export function surfaces(scene) {
  const atlas = surfaceAtlas()
  const assigned = new Set()
  scene.traverse(obj => {
    const mat = obj.material
    if (!mat?.isMeshLambertMaterial || mat.map || mat.transparent || mat.userData.campusWater || assigned.has(mat)) return
    assigned.add(mat)
    mat.customProgramCacheKey = () => 'campus-surfaces-v4'
    mat.onBeforeCompile = shader => {
      shader.uniforms.grain = {value:atlas}
      sitePosition(shader)
      shader.fragmentShader = 'uniform sampler2D grain; varying vec3 vSite;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 base = diffuseColor.rgb;
        float up = dot(normal,viewMatrix[1].xyz);
        bool grass = base.g > base.r*1.24 && base.g > base.b*1.35;
        bool brick = abs(up)<.46 && base.r>.13 && base.r>base.g*1.48 && base.g>base.b*1.26;
        bool concrete = !grass && base.g>.13 && base.g>base.r*.57 && base.b>base.r*.43;
        vec2 planar = vSite.xz + vec2(.48,.76)*vSite.y;
        vec2 detailUV = planar*.115;
        if (brick) {
          float nx = dot(normal,viewMatrix[0].xyz), nz = dot(normal,viewMatrix[2].xyz);
          // 8 x 8 course atlas: 27 cm across, 8.3 cm tall, half-width offset.
          detailUV = vec2(abs(nz)>abs(nx) ? vSite.x : vSite.z, vSite.y) / vec2(2.16,.664);
        }
        vec4 detail = texture2D(grain,detailUV);
        float wide = texture2D(grain,planar*.0077).g-.5;
        float grit = detail.r-.5;
        float lum = dot(outgoingLight,vec3(.2126,.7152,.0722));
        if(grass) {
          outgoingLight *= vec3(.72,.78,.69)*(1.+wide*.36+grit*.29);
        } else if(brick) {
          vec3 clay = mix(outgoingLight,vec3(lum)*vec3(1.09,.98,.91),.30);
          clay *= 1.+wide*.30+(detail.a-.5)*.17+grit*.12;
          vec3 joint = vec3(lum)*vec3(1.045,1.,.93);
          outgoingLight = mix(clay,joint,detail.b*.4);
        } else if(concrete) {
          float top = smoothstep(.26,.97,up);
          // Sun-baked slabs get longer wavelength patches, vertical trim stays cleaner.
          float stain = smoothstep(-.08,.24,wide);
          vec3 slab = mix(outgoingLight,vec3(lum)*vec3(1.033,1.,.947),.12+.30*top);
          outgoingLight = slab*(1.-stain*(.05+.14*top)+wide*.18+grit*.16);
        } else {
          outgoingLight *= 1.+wide*.15+grit*.16;
        }
        float foot = (1.-smoothstep(-.25,2.9,vSite.y))*(1.-smoothstep(.08,.73,abs(up)));
        float soffit = smoothstep(.12,.82,-up);
        outgoingLight *= 1.-.19*foot-.09*soffit;
        if(base.b>base.r*1.4 && base.b>base.g && abs(up)<.2) {
          vec3 n = inverseTransformDirection(normal,viewMatrix);
          vec3 eye = normalize(cameraPosition-vSite);
          vec3 ray = reflect(-eye,n);
          float sky = smoothstep(-.11,.27,ray.y+.035*wide);
          float grazing = 1.-clamp(dot(eye,n),0.,1.);
          vec3 reflectedSky = mix(vec3(.019,.036,.042),vec3(.26,.36,.41),sky);
          outgoingLight = mix(outgoingLight*vec3(.72,.77,.83),reflectedSky,.09+.22*grazing*grazing);
        }
        outgoingLight = mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.10);
        #include <opaque_fragment>
      `)
    }
  })
}
