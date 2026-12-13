import { chromium } from 'playwright'
import { createServer } from 'vite'
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'

// Seconds, start and end poses in the same coordinates as src/places.js.
const shots = [
  [8,[920,488,802,-21,32,0],[940,440,522,-6,26,0]],
  [7,[939,253,92,16,16,6],[939,253,51,0,7,6]],
  [9,[940,397,176,0,14,3],[940,493,114,0,9,3]],
  [7,[940,499,26,-22,13,4.4],[940,499,17,10,5,4.4]],
  [7,[940,722,362,0,17,12],[940,769,228,0,11,17]],
  [7,[940,777,212,-12,18,18],[940,777,253,-46,33,15]],
  [7,[1090,562,307,150,47,6],[1080,556,225,177,36,7]],
  [7,[809,543,161,-97,27,4],[809,543,117,-67,17,3]],
  [7,[1152,935,386,-45,46,2],[1152,935,269,-15,27,3]],
  [6,[742,959,195,43,32,4],[742,959,137,12,23,4]],
  [7,[940,973,260,157,29,9],[940,973,370,187,43,4]],
  [7,[796,1599,742,157,46,8],[780,1500,481,177,54,2]],
  [6,[889,1555,74,49,21,3],[889,1555,39,30,12,3]],
  [7,[810,1360,396,203,42,5],[810,1300,273,176,31,6]],
  [6,[791,1202,67,-22,20,3],[791,1202,35,-7,10,3]],
  [9,[819,1145,155,101,36,4],[847,1128,101,72,19,5]],
  [6,[894,1066,74,192,20,3],[894,1066,37,174,10,3]],
  [7,[569,1370,97,164,18,-2.6],[569,1370,63,151,11,-2.6]],
  [7,[523,1314,97,-6,15,-2],[523,1314,157,8,31,-2]],
  [7,[593,1135,306,153,33,3],[600,1080,435,183,47,1]],
  [15,[940,769,265,24,21,15],[917,655,1100,-16,42,0]],
]

const preview = process.argv.includes('--preview')
const fps = 30
const dir = 'test-results/movie'
mkdirSync(dir, {recursive:true})
const clips = shots.map((_,i) => dir+'/'+i+'.mp4')
const server = await createServer({logLevel:'error',server:{hmr:false}})
await server.listen()
let browser
try {
  const wsl = existsSync('/dev/dxg')
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
    headless: !wsl,
    env: wsl ? {...process.env, GALLIUM_DRIVER:'d3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME:'NVIDIA'} : process.env,
    args: wsl ? ['--use-angle=gl','--ignore-gpu-blocklist','--disable-gpu-sandbox'] : ['--enable-gpu'],
  })
  const page = await browser.newPage({viewport: preview ? {width:640,height:360} : {width:1920,height:1080}})
  await page.route('**/film.html', route => route.fulfill({contentType:'text/html', body:'<canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0] + 'film.html')
  if (!preview) {
    await page.exposeFunction('finishClip', (index,data) => {
      const fade = index === shots.length-1
        ? ['-vf','fade=out:st='+(shots[index][0]-1.5)+':d=1.46','-c:v','libx264','-crf','15','-bf','0']
        : ['-c:v','copy']
      execFileSync('ffmpeg',['-loglevel','error','-y','-r',String(fps),'-f','h264','-i','-',...fade,dir+'/current.mp4'],
        {input:Buffer.from(data,'base64')})
      renameSync(dir+'/current.mp4',clips[index])
    })
  }
  page.on('console', msg => console.log(msg.text()))
  const sheet = await page.evaluate(async ({shots, preview, fps, skip}) => {
    const { viewer } = await import('/src/viewer.js')
    const plan = new Image()
    plan.src = '/plan.jpg'
    await plan.decode()
    const canvas = document.querySelector('canvas')
    const campus = viewer(canvas,plan,()=>{},()=>{})
    const gl = canvas.getContext('webgl2')
    console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))
    const board = document.createElement('canvas')
    board.width = 6*224
    board.height = Math.ceil(shots.length/2)*126
    const ctx = board.getContext('2d')
    for (const [index,[seconds,start,end]] of shots.entries()) {
      if (!preview && skip[index]) continue
      const chunks = []
      let failure
      const encoder = !preview && new VideoEncoder({
        output(chunk) {
          const bytes = new Uint8Array(chunk.byteLength)
          chunk.copyTo(bytes)
          chunks.push(bytes)
        },
        error(e) {failure=e},
      })
      if (encoder) encoder.configure({codec:'avc1.640028',avc:{format:'annexb'},latencyMode:'realtime',
        width:1920,height:1080,framerate:fps,bitrate:30000000})
      const frames = preview ? 3 : seconds*fps
      for (let i=0; i<frames; i++) {
        const t = i/(frames-1)
        const u = t - 0.35*Math.sin(2*Math.PI*t)/(2*Math.PI)
        const pose = start.map((v,k) => v+(end[k]-v)*u)
        pose[2] = start[2] * (end[2]/start[2])**u
        campus.drawFrame(pose)
        if (gl.isContextLost()) throw Error('WebGL context lost')
        if (preview) ctx.drawImage(canvas,(index%2*3+i)*224,Math.floor(index/2)*126,224,126)
        else {
          const frame = new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps)})
          encoder.encode(frame,{keyFrame:i%60===0})
          frame.close()
          if (encoder.encodeQueueSize > 5) await new Promise(resolve=>setTimeout(resolve,10))
          if (failure) throw failure
        }
      }
      if (!preview) {
        await encoder.flush()
        encoder.close()
        if (chunks.length !== frames) throw Error('Missing frames')
        const reader = new FileReader()
        const ready = new Promise(resolve=>reader.onload=resolve)
        reader.readAsDataURL(new Blob(chunks))
        await ready
        await window.finishClip(index,reader.result.split(',')[1])
        console.log(index+1, Math.round(performance.now()/1000))
      }
    }
    if (preview) return board.toDataURL('image/jpeg',0.94)
  }, {shots,preview,fps,skip:clips.map(path=>process.argv.includes('--resume') && existsSync(path))})
  if (preview) writeFileSync(dir+'/storyboard.jpg', Buffer.from(sheet.split(',')[1],'base64'))
  else {
    writeFileSync(dir+'/list.txt', clips.map((_,i)=>'file '+i+'.mp4').join('\n'))
    execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-i',dir+'/list.txt','-c','copy','-movflags','+faststart','sysu-east.mp4'])
  }
} finally {
  await browser?.close()
  await server.close()
}
