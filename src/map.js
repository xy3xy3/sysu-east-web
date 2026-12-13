import planUrl from '../assets/map.jpg?url'
import perspectiveUrl from '../assets/广州校区东校园立体地图.jpeg?url'
import amapUrl from '../assets/PixPin_2026-12-13_01-17-19.png?url'
import satelliteUrl from '../assets/PixPin_2026-12-13_01-17-41.png?url'
import { drawBanks } from './landscape.js'

export function minimap(plan) {
  const ctx = document.querySelector('#minimap canvas').getContext('2d')
  const terrain = document.createElement('canvas')
  terrain.width = plan.naturalWidth
  terrain.height = plan.naturalHeight
  const ink = terrain.getContext('2d')
  ink.drawImage(plan, 0, 0)
  const image = ink.getImageData(0, 0, terrain.width, terrain.height)
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    let color = 0xe5ede2
    if (g > r + 28 && g > b + 10) color = g < 160 ? 0x9ccc92 : 0xc8e2ae
    else if (b > r + 32 && g > r + 24) color = 0x85c6e2
    else if (r > g + 30 || r > b + 60) color = 0xe7b68e
    else if (r < 75) color = 0xb6c5b4
    else if (r < 175) color = 0xffffff
    data[i] = color >> 16
    data[i + 1] = color >> 8 & 255
    data[i + 2] = color & 255
  }
  ink.putImageData(image, 0, 0)
  drawBanks(ink)
  // Correct the through-road on the older paper map, leaving only campus paths.
  ink.strokeStyle = '#bfddab'
  ink.lineWidth = 37
  ink.stroke(new Path2D('M890 1548 Q686 1610 584 1731 M1063 1556 L1102 1857'))
  ink.lineWidth = 6
  ink.strokeStyle = '#fff'
  ink.stroke(new Path2D('M592 1717 L748 1611 L881 1564 M699 1557 L748 1611 L870 1740 M883 1565 L891 1732 M1063 1556 L1102 1857'))
  return (x, z, angle) => {
    ctx.fillStyle = '#e5ede2'
    ctx.fillRect(0, 0, 380, 276)
    ctx.drawImage(terrain, x - 548, z - 398, 1096, 796, 0, 0, 380, 276)
    ctx.save()
    ctx.translate(190, 138)
    ctx.rotate((180 + angle) * Math.PI / 180)
    ctx.fillStyle = '#08785646'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 95, -2.1, -1.04)
    ctx.fill()
    ctx.fillStyle = '#007e59'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(0, 0, 13, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}

export function setupArchive(onOpen) {
  const archive = document.querySelector('#archive')
  const tabs = archive.querySelectorAll('.media-head div button')
  const media = archive.querySelector('.media')
  const img = media.querySelector('img')
  const tools = media.querySelector('.group')
  const maps = [planUrl, perspectiveUrl, amapUrl, satelliteUrl]
  let scale = 1, x = 0, y = 0, drag
  function update() {
    const clamp = (v, range) => Math.min(range, Math.max(-range, v))
    const fit = Math.min(media.clientWidth / img.naturalWidth, media.clientHeight / img.naturalHeight)
    if (!Number.isFinite(fit)) return
    x = clamp(x, Math.max(0, (img.naturalWidth * fit * scale - media.clientWidth) / 2))
    y = clamp(y, Math.max(0, (img.naturalHeight * fit * scale - media.clientHeight) / 2))
    img.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')'
  }
  function zoom(factor, dx = 0, dy = 0) {
    const next = Math.min(16, Math.max(1, scale * factor))
    x = dx + (x - dx) * next / scale
    y = dy + (y - dy) * next / scale
    scale = next
    update()
  }
  function show(index) {
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
    img.src = maps[index]
    img.alt = tabs[index].textContent
    scale = 1
    x = y = 0
    update()
  }
  document.querySelector('#minimap').onclick = () => {
    onOpen()
    archive.showModal()
    show(0)
  }
  document.querySelector('#close').onclick = () => archive.close()
  archive.onclick = event => { if (event.target === archive) archive.close() }
  tabs.forEach((button, i) => { button.onclick = () => show(i) })
  img.onload = update
  img.onpointerdown = event => {
    img.setPointerCapture(event.pointerId)
    drag = [x - event.clientX, y - event.clientY]
  }
  img.onpointermove = event => {
    if (!drag) return
    x = drag[0] + event.clientX
    y = drag[1] + event.clientY
    update()
  }
  img.onlostpointercapture = () => { drag = null }
  img.ondblclick = () => zoom(scale > 1 ? 1 / scale : 2.5)
  img.onwheel = event => {
    event.preventDefault()
    const rect = media.getBoundingClientRect()
    zoom(Math.exp(-event.deltaY * 0.002), event.clientX - rect.x - rect.width / 2, event.clientY - rect.y - rect.height / 2)
  }
  tools.firstElementChild.onclick = () => zoom(1.45)
  tools.lastElementChild.onclick = () => zoom(1 / 1.45)
}
