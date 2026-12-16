// Run after pnpm build --base ./ : node test/roam.js
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4192 }, logLevel: 'error' })
const chrome = '/usr/bin/google-chrome'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
  args: ['--enable-unsafe-swiftshader'],
})

async function check(touch) {
  const name = touch ? 'touch' : 'keyboard'
  const viewport = touch ? {width: 390, height: 844} : {width: 1280, height: 720}
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch,
    deviceScaleFactor: Number(process.env.ROAM_DPR || 1),
  })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  const press = (id, key) => touch ? page.tap(id) : key ? page.keyboard.press(key) : page.click(id)
  const pressed = async (id, value) =>
    assert.equal(await page.getAttribute(id, 'aria-pressed'), String(value), id)
  const capture = stage => page.screenshot({path: 'test-results/roam-' + name + '-' + stage + '.png'})
  const cdp = touch ? await page.context().newCDPSession(page) : null
  const fingers = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints})
  async function center(id) {
    const rect = await page.locator(id).boundingBox()
    assert.ok(rect, id + ' visible')
    return {id: 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2}
  }

  try {
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('#loading', {state: 'detached'})
    await pressed('[data-view="overview"]', true)
    console.log(name, 'overview rendered')
    await press('#tour')
    await pressed('#tour', true)
    // Observe the existing map output, not a test-only player state or game API.
    const trace = await page.evaluateHandle(() => {
      const ctx = document.querySelector('#minimap canvas').getContext('2d')
      const draw = ctx.drawImage, rotate = ctx.rotate
      const pos = {frames: 0}
      ctx.drawImage = function (source, x, z, w, h, ...args) {
        pos.frames++
        pos.x = x + w / 2
        pos.z = z + h / 2
        return draw.call(this, source, x, z, w, h, ...args)
      }
      ctx.rotate = function (angle) {
        pos.heading = angle - Math.PI
        return rotate.call(this, angle)
      }
      return pos
    })
    const nextFrame = async () => page.waitForFunction(({pos, frames}) => pos.frames > frames,
      {pos: trace, frames: (await trace.jsonValue()).frames})
    const moved = (from, distance) => page.waitForFunction(({pos, from, distance}) =>
      Math.hypot(pos.x - from.x, pos.z - from.z) > distance, {pos: trace, from, distance})
    const stopped = () => page.waitForFunction(() => document.querySelector('#roam-speed').textContent === '0')

    await press('#roam-enter')
    await page.waitForSelector('#roam-hud')
    await pressed('#tour', false)
    await pressed('#roam-view', false)
    await pressed('#roam-bike', false)
    assert.equal(await page.isVisible('#labels'), false)
    await page.waitForFunction(pos => Math.abs(pos.x - 939) < 2 && Math.abs(pos.z - 222) < 4, trace)
    const start = await trace.jsonValue()
    console.log(name, 'spawned', start)
    await capture('walk')
    await press('#roam-bike', 'f')
    await pressed('#roam-bike', true)
    await moved(start, 0.25)
    const saddle = await trace.jsonValue()
    console.log(name, 'mounted', saddle)
    await capture('bike')
    await press('#roam-view', 'v')
    await pressed('#roam-view', true)
    await nextFrame()
    await capture('bike-pov')
    console.log(name, 'first person')

    if (touch) {
      const stick = await center('#roam-stick')
      const ahead = {...stick, y: stick.y - 48}
      await fingers('touchStart', stick)
      await fingers('touchMove', ahead)
      await moved(saddle, 1.25)
      await fingers('touchMove', {...ahead, x: stick.x + 42})
    } else {
      await page.keyboard.down('w')
      await moved(saddle, 1.25)
      await page.keyboard.down('d')
    }
    await page.waitForFunction(({pos, saddle}) =>
      pos.heading > saddle.heading + 0.05 && pos.x < saddle.x - 0.025, {pos: trace, saddle})
    if (touch) {
      await fingers('touchEnd')
      await fingers('touchStart', await center('#roam-action'))
    } else {
      await page.keyboard.up('d')
      await page.keyboard.up('w')
      await page.keyboard.down('Space')
    }
    await stopped()
    if (touch) await fingers('touchEnd')
    else await page.keyboard.up('Space')
    const parked = await trace.jsonValue()
    console.log(name, 'ride and brake', saddle, parked)
    await press('#roam-bike', 'f')
    await pressed('#roam-bike', false)
    await moved(parked, 0.25)
    const feet = await trace.jsonValue()
    await capture('walk-pov')

    if (touch) {
      const stick = await center('#roam-stick')
      const ahead = {...stick, y: stick.y - 46}
      const hand = {id: 2, x: 184, y: 359}
      await fingers('touchStart', stick)
      await fingers('touchMove', ahead)
      await fingers('touchStart', ahead, hand)
      await fingers('touchMove', ahead, {...hand, x: hand.x + 62})
    } else {
      await page.mouse.move(600, 325)
      await page.mouse.down()
      await page.mouse.move(662, 325)
      await page.mouse.up()
      await page.keyboard.down('Shift')
      await page.keyboard.down('w')
    }
    await page.waitForFunction(({pos, feet}) =>
      pos.heading > feet.heading + 0.1 && Math.hypot(pos.x - feet.x, pos.z - feet.z) > 1,
      {pos: trace, feet})
    if (touch) await fingers('touchEnd')
    else {
      await page.keyboard.up('w')
      await page.keyboard.up('Shift')
    }
    await stopped()
    console.log(name, 'walk and drag', feet, await trace.jsonValue())
    await press('#roam-view', 'v')
    await pressed('#roam-view', false)
    if (touch) {
      await page.setViewportSize({width: 844, height: 390})
      await center('#roam-stick')
      await capture('landscape')
    }
    await press('#roam-exit', 'Escape')
    await page.waitForSelector('#roam-enter')
    if (touch) await page.setViewportSize(viewport)
    await press('#start-search')
    await page.fill('#query', '图书馆')
    await page.keyboard.press('Enter')
    await page.waitForSelector('.label.selected')
    await press('#minimap')
    await page.waitForSelector('#archive[open]')
    await press('#close')
    console.log(name, 'restored browser controls')
    await page.evaluate(() => { location.hash = 'north-gate' })
    await page.waitForFunction(pos => Math.abs(pos.x - 939) < 1 && Math.abs(pos.z - 253) < 1, trace)
    const before = await trace.jsonValue()
    const x = viewport.width * 0.5, y = viewport.height * 0.55
    if (touch) {
      await fingers('touchStart', {id: 1, x, y})
      await fingers('touchMove', {id: 1, x: x + 64, y})
      await fingers('touchEnd')
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 64, y)
      await page.mouse.up()
    }
    await page.waitForFunction(({pos, before}) => Math.abs(pos.heading - before.heading) > 0.1,
      {pos: trace, before})
    assert.deepEqual(errors, [])
    console.log(name, 'roam, map, search and orbit passed')
  } catch (err) {
    console.error(name, errors, await page.locator('body').innerText().catch(() => ''))
    await capture('error').catch(() => {})
    throw err
  } finally {
    await page.close()
  }
}

try {
  if (process.env.ROAM_DEVICE !== 'touch') await check(false)
  if (process.env.ROAM_DEVICE !== 'keyboard') await check(true)
} finally {
  await browser.close()
  await server.close()
}
