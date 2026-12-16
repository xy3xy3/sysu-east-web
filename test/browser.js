import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5180 }, logLevel: 'error' })
await server.listen()
const chrome = '/usr/bin/google-chrome'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
  args: ['--enable-unsafe-swiftshader'],
})

async function check(width, height) {
  const page = await browser.newPage({ viewport: {width, height} })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#loading', {state: 'detached'})

  // Sample during draw, before WebGL releases the frame's drawing buffer.
  const pixels = () => page.evaluate(async () => {
    window.dispatchEvent(new Event('resize'))
    await new Promise(requestAnimationFrame)
    const canvas = document.querySelector('#world')
    const thumb = document.createElement('canvas')
    thumb.width = 48
    thumb.height = 36
    const ctx = thumb.getContext('2d')
    ctx.drawImage(canvas, 0, 0, 48, 36)
    return Array.from(new Uint32Array(ctx.getImageData(0, 0, 48, 36).data.buffer))
  })
  const initial = await pixels()
  assert.ok(new Set(initial).size > 300, 'Canvas must contain a detailed scene')
  await page.screenshot({path: 'test-results/overview-' + width + '.png'})
  await page.mouse.move(width / 2, height * 0.6)
  await page.mouse.down()
  await page.mouse.move(width / 2 + 70, height * 0.6 + 50)
  await page.mouse.up()
  const moved = await pixels()
  assert.ok(initial.filter((v, i) => v !== moved[i]).length > initial.length / 2, 'Camera drag')
  await page.click('#tags')
  assert.equal(await page.locator('#labels').isVisible(), false)
  await page.click('#start-search')
  await page.fill('#query', '图书馆')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.label.selected')
  await page.waitForTimeout(1700)
  await page.screenshot({path: 'test-results/library-' + width + '.png'})
  await page.click('#minimap')
  const tabs = page.locator('.media-head div button')
  assert.equal(await tabs.count(), 5)
  assert.equal(await page.locator('.map-sheet canvas').isVisible(), true)
  assert.equal(await page.locator('.map-sheet img').isVisible(), false)
  assert.equal(await page.locator('video').count(), 0)
  for (let i = 1; i < 5; i++) {
    await tabs.nth(i).click()
    await page.locator('.media img').evaluate(img => img.decode())
  }
  await page.screenshot({path: 'test-results/satellite-' + width + '.png'})
  await page.click('#close')
  await page.click('#tour')
  await page.waitForTimeout(1500)
  assert.notDeepEqual(await pixels(), moved)
  await page.click('#tour')
  assert.equal(await page.getAttribute('#tour', 'aria-pressed'), 'false')
  const seen = new Set()
  for (const id of ['statue', 'east-gate', 'mingde', 'bridge', 'south-gate', 'tunnel-gate', 'dorm-gate',
    'library-hill', 'east-slope', 'west-slope', 'bend']) {
    await page.evaluate(name => { location.hash = name }, id)
    await page.waitForTimeout(1550)
    const frame = await pixels()
    assert.ok(new Set(frame).size > 180, id + ' must render a detailed scene')
    const signature = frame.join(',')
    assert.ok(!seen.has(signature), id + ' must have its own viewpoint')
    seen.add(signature)
    await page.screenshot({path: 'test-results/' + id + '-' + width + '.png'})
  }
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, height, new Set(initial).size, 'distinct canvas samples, browser checks passed')
}

try {
  await check(1366, 768)
  await check(390, 844)
} finally {
  await browser.close()
  await server.close()
}
