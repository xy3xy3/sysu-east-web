import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'

const engine=process.env.ENGINE==='webkit'?webkit:chromium
const chrome='/usr/bin/google-chrome'
const executablePath=process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined)
const dialog=readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/<dialog id="archive">[\s\S]+?<\/dialog>/)[0]
const server=await createServer({server:{host:'127.0.0.1',port:Number(process.env.PORT)||5210},
  cacheDir:process.env.MAP_TEST_VITE_CACHE,logLevel:'error'})
await server.listen()
let browser
try {
  browser=await engine.launch(engine===webkit?{}:{executablePath})
  for(const touch of [false,true]){
    const page=await browser.newPage({hasTouch:touch,viewport:touch?
      {width:390,height:840}:{width:1100,height:710}})
    const errors=[]
    const refs=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('request',r=>{
      if(r.resourceType()==='image' && /\/assets\/map(?:-[^/]+)?\.jpg$/.test(new URL(r.url()).pathname))
        refs.push(r.url())
    })
    await page.route('**/map-fixture',route=>route.fulfill({contentType:'text/html',body:
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/src/style.css"><button id="minimap">地图</button>${dialog}
      <script type="module">import {setupArchive} from '/src/map.js';
      const terrain=Object.assign(document.createElement('canvas'),{width:1564,height:1989});
      terrain.getContext('2d').fillRect(0,0,1564,1989);
      window.maps=setupArchive({campusMap:{terrain,position:[939,478,0]},
        canTeleport:()=>true,onTeleport:(x,z)=>{window.dest=[x,z];return true}});</script>`}))
    await page.goto(server.resolvedUrls.local[0]+'map-fixture')
    await page.waitForFunction(()=>window.maps)
    const archive=page.locator('#archive'), sheet=archive.locator('.map-sheet')
    const canvas=sheet.locator('canvas')
    const open=async()=>{
      await page.evaluate(()=>window.maps.open())
      assert.equal(await canvas.isVisible(),true)
      assert.equal(await sheet.locator('img').isVisible(),false)
      assert.equal(await archive.locator('[aria-pressed=true]').first().textContent(),'校园地图')
    }
    const point=(x,z)=>canvas.evaluate((c,[x,z])=>{
      const r=c.getBoundingClientRect(),f=Math.min(r.width/c.width,r.height/c.height)
      return [r.left+(r.width-c.width*f)/2+f*x,r.top+(r.height-c.height*f)/2+f*z]
    },[x,z])
    const closeAt=async(x,z)=>{
      await archive.waitFor({state:'hidden',timeout:4000})
      const [a,b]=await page.evaluate(()=>window.dest)
      assert.ok(Math.hypot(x-a,z-b)<5,JSON.stringify({expected:[x,z],actual:[a,b]}))
    }
    await open()
    assert.deepEqual(refs,[],'default map must not fetch the original plan')
    if(touch){
      const [a,b]=await point(939,478)
      await page.touchscreen.tap(a,b)
      assert.equal(await archive.isVisible(),true)
      await page.locator('#map-teleport').tap()
      await page.touchscreen.tap(a,b)
      await closeAt(939,478)
    }else{
      await page.getByLabel('放大地图').click()
      const [a,b]=await point(939,478)
      await page.mouse.move(a,b)
      await page.mouse.down({button:'right'})
      await page.mouse.move(a+28,b+16)
      await page.mouse.up({button:'right'})
      assert.equal(await archive.isVisible(),true)
      assert.deepEqual(await point(939,478),[a,b])
      await page.mouse.click(a,b,{button:'right'})
      await closeAt(939,478)
      await open()
      const [c,d]=await point(880,299)
      await page.keyboard.down('Control')
      await page.mouse.click(c,d)
      await page.keyboard.up('Control')
      await closeAt(880,299)
      await open()
      const [e,f]=await point(939,478)
      const accepted=await sheet.evaluate((element,[x,y])=>element.dispatchEvent(new MouseEvent(
        'contextmenu',{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y})),[e,f])
      assert.equal(accepted,false)
      await closeAt(939,478)
    }
    await open()
    assert.deepEqual(refs,[])
    await archive.getByRole('button',{name:'原版平面图'}).click()
    await sheet.locator('img').evaluate(el=>el.decode())
    assert.equal(refs.length,1)
    await archive.getByRole('button',{name:'校园地图',exact:true}).click()
    assert.equal(await canvas.isVisible(),true)
    await archive.locator('#close').click()
    assert.equal(await archive.isVisible(),false)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(engine.name(),touch?'touch':'desktop','map input and lazy loading passed')
  }
}finally{
  await browser?.close()
  await server.close()
}
