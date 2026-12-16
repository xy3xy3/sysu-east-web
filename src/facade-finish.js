import * as T from 'three'

let sample
function facadeAtlas() {
  if (sample) return sample
  const size=128, data=new Uint8Array(size*size*4)
  function hash(x,y,seed=0) {
    let n=Math.imul(1597334677,x+241+seed)^Math.imul(3812015801,y+631)
    n=Math.imul(n^(n>>>16),2246822519)
    return ((n^(n>>>13))>>>0)/4294967295
  }
  const fade=t=>t*t*(3-2*t)
  const {lerp}=T.MathUtils
  function grain(x,y,nx,ny,seed) {
    const ix=Math.floor(x),iy=Math.floor(y)
    const at=(a,b)=>hash((ix+a)%nx,(iy+b)%ny,seed)
    const a=fade(x-ix), b=fade(y-iy)
    return lerp(lerp(at(0,0),at(1,0),a),lerp(at(0,1),at(1,1),a),b)
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const k=(x+y*size)*4
    const u=(x+.5)/16, v=(y+.5)/16
    const row=Math.floor(v), offset=u+(row%2)*.5
    const dx=offset%1, dy=v%1
    const bed=Math.min(1.53*Math.min(dx,1-dx),Math.min(dy,1-dy))
    const chipped=(hash(x,y,108)-.5)*.062
    const bevel=1-T.MathUtils.smoothstep(bed+chipped,.030,.115)
    const broad=grain(x/32,y/32,4,4,31)
    const runoff=grain(x/8,y/64,16,2,23)
    data[k]=255*(.49*hash(x,y)+.51*grain(x/4,y/4,32,32,96))
    data[k+1]=255*(.54*broad+.46*runoff)
    data[k+2]=255*bevel
    data[k+3]=255*hash(Math.floor(offset)%8,row,122)
  }
  sample=new T.DataTexture(data,size,size,T.RGBAFormat)
  sample.name='Campus shared brick, stone and glass masks'
  sample.wrapS=sample.wrapT=T.RepeatWrapping
  sample.magFilter=T.LinearFilter
  sample.minFilter=T.LinearMipmapLinearFilter
  sample.generateMipmaps=true
  sample.anisotropy=2
  sample.needsUpdate=true
  return sample
}

export function facadeFinish({trim=false,vertexColors=false}={}) {
  // The sampler contains procedural linear masks, not a colour map. Keep it
  // on material.map to share Three.js's normal cache/texture binding, and
  // replace the standard model-UV lookup with a world-aligned lookup below.
  const material=new T.MeshLambertMaterial({map:facadeAtlas(),vertexColors})
  material.customProgramCacheKey=()=>trim?'campus-facade-bays-v1':'campus-facade-shell-v1'
  material.onBeforeCompile=shader=>{
    const bayVarying=trim?'varying vec2 vFacadeHeight;\n':''
    shader.vertexShader='varying vec3 vFacadePoint;\n'+bayVarying+
      shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 anchor=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        anchor=instanceMatrix*anchor;
      #endif
      vFacadePoint=(modelMatrix*anchor).xyz;
      ${trim?`
        vFacadeHeight=vec2(uv.y,0.);
        #ifdef USE_INSTANCING
          vFacadeHeight.y=length(instanceMatrix[1].xyz);
        #endif` : ''}
      `)
    shader.fragmentShader='varying vec3 vFacadePoint;\n'+bayVarying+
      shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <opaque_fragment>',`
      vec3 base=diffuseColor.rgb;
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      float wall=(1.-smoothstep(.32,.72,abs(n.y)));
      vec3 pos=vFacadePoint;
      vec2 along=vec2(n.z,-n.x)*inversesqrt(max(.001,dot(n.xz,n.xz)));
      float longitude=dot(pos.xz,along);
      bool green=base.g>base.r*1.24 && base.g>base.b*1.35;
      bool brick=wall>.65 && base.r>.10 && base.r>base.g*1.67 && base.g>base.b*1.12;
      bool clayRoof=n.y>.83 && base.r>.42 && base.r>base.g*2.2 &&
        base.g>base.b*1.50 && pos.y>31.;
      bool glass=wall>.68 && base.b>base.r*1.38 && base.b>base.g*1.03 && base.r<.20;

      // Along-wall metres, even on the rotated campus buildings. Yard/roof
      // textures use the top projection instead. The atlas is trilinear;
      // retreat to a clean colour before the mortar gets subpixel.
      vec2 face=vec2(longitude,pos.y);
      vec2 laid=brick?face/vec2(2.16,.664):
        clayRoof?pos.xz/vec2(2.20,1.70):mix(pos.xz,face,wall)*.37;
      vec4 rough=texture2D(map,laid);
      float cloud=texture2D(map,
        mix(pos.xz,face,wall)*vec2(.053,.065)+vec2(dot(n.xz,vec2(.31,.29)),.24)).g-.5;
      float dist2=dot(cameraPosition-pos,cameraPosition-pos);
      float detail=1.-smoothstep(1800.,21200.,dist2);
      float pores=detail*(rough.r-.5);
      float luminance=dot(outgoingLight,vec3(.2126,.7152,.0722));

      if(green) {
        outgoingLight*=vec3(.72,.78,.69)*(1.+cloud*.36+pores*.27);
      } else if(clayRoof) {
        // The library has a cohesive fired-clay roof, not chalky concrete.
        // Downweight the joints and let the tiles/moss break up the sunlit plane.
        vec3 tile=mix(outgoingLight,luminance*vec3(1.16,.97,.83),.22);
        tile*=.89+cloud*.26+detail*(rough.a-.5)*.23+pores*.23;
        outgoingLight=mix(tile,luminance*vec3(.99,.86,.75),rough.b*detail*.28);
      } else if(brick) {
        vec3 clay=mix(outgoingLight,luminance*vec3(1.09,.98,.91),.27);
        clay*=1.+cloud*.23+detail*(rough.a-.5)*.21+pores*.22;
        vec3 mortar=luminance*vec3(1.13,1.07,1.00);
        outgoingLight=mix(clay,mortar,rough.b*detail*.54);
      } else if(glass) {
        vec3 eye=normalize(cameraPosition-pos);
        vec3 ray=reflect(-eye,n);
        float sky=smoothstep(-.23,.32,ray.y+cloud*.15);
        float fresnel=1.-clamp(dot(eye,n),0.,1.);
        vec3 skyTint=mix(vec3(.020,.039,.041),vec3(.30,.39,.43),sky);
        float pane=1.+cloud*.32;
        ${trim?`
        float rise=max(.10,vFacadeHeight.y);
        float sill=(1.-smoothstep(.02,.26, vFacadeHeight.x*rise));
        float lintel=(1.-smoothstep(.04,.42, (1.-vFacadeHeight.x)*rise));
        pane*=1.-.17*sill-.23*lintel;
        `:''}
        vec3 interior=outgoingLight*vec3(.70,.76,.77)*pane;
        outgoingLight=mix(interior,skyTint,.13+.27*fresnel*fresnel);
      } else {
        float horizontal=smoothstep(.48,.94,n.y);
        float streak=smoothstep(.015,.33,cloud);
        float core=.10+.19*horizontal;
        vec3 stone=mix(outgoingLight,luminance*vec3(1.033,1.,.951),core);
        float shade=1.+cloud*.16-streak*(.095+.07*horizontal)+pores*.21;
        ${trim?`
        // Concrete lip on the vertical face, fading across 18 centimetres.
        float yMeters=vFacadeHeight.x*vFacadeHeight.y;
        float flush=wall*(1.-smoothstep(.012,.18,yMeters))
          *smoothstep(.45,1.2,vFacadeHeight.y)*detail;
        shade*=1.-.17*flush;
        `:''}
        outgoingLight=stone*shade;
      }
      float baseContact=(1.-smoothstep(.05,2.7,pos.y))*wall;
      outgoingLight*=1.-baseContact*.15-smoothstep(.18,.86,-n.y)*.085;
      #include <opaque_fragment>
      `)
  }
  return material
}
