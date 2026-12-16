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

export function setupArchive(options = {}) {
  const {
    onOpen, onClose, onTeleport, canTeleport = () => false,
    planWidth = 1564, planHeight = 1989,
  } = typeof options === 'function' ? {onOpen:options} : options
  const archive = document.querySelector('#archive')
  const tabs = archive.querySelectorAll('.media-head div button')
  const media = archive.querySelector('.media')
  const img = media.querySelector('img')
  const tools = media.querySelector('.group')
  const maps = [planUrl, perspectiveUrl, amapUrl, satelliteUrl]
  const pointers = new Map()
  let index = 0, scale = 1, x = 0, y = 0
  let moved = false, selecting = false, notified = false

  // Touch has a distinct, reversible target mode. A regular tap, drag,
  // double click or pinch can never accidentally send a destination.
  const nav = document.createElement('div')
  nav.className = 'archive-navigation'
  Object.assign(nav.style,{
    display:'none',alignItems:'center',flexWrap:'wrap',gap:'6px 12px',
    padding:'6px 10px',background:'#edf3ee',fontSize:'13px',
  })
  const choose = document.createElement('button')
  choose.id = 'map-teleport'
  choose.type = 'button'
  Object.assign(choose.style,{
    padding:'7px 10px',borderRadius:'5px',background:'#d9eee3',fontWeight:'600',
  })
  const hint = document.createElement('span')
  hint.id = 'map-nav-status'
  hint.setAttribute('role','status')
  choose.setAttribute('aria-describedby',hint.id)
  nav.append(choose,hint)
  media.before(nav)

  function usable() {
    return archive.open && index === 0 && !!onTeleport && canTeleport()
  }
  function refresh(message) {
    const roaming = archive.open && !!onTeleport && canTeleport()
    const enabled = roaming && index === 0
    if (!enabled) selecting = false
    nav.style.display = roaming ? 'flex' : 'none'
    choose.hidden = !enabled
    choose.textContent = selecting ? '取消点选' : '点选传送'
    choose.setAttribute('aria-pressed',String(selecting))
    hint.textContent = typeof message === 'string' ? message :
      !enabled ? '切到平面图后可以传送。' :
      selecting ? '点一下目的地；拖动或双指缩放仍可查看地图。' :
      '右键平面图可传送。手机可以先点「点选传送」。'
    img.style.cursor = selecting ? 'crosshair' : 'grab'
  }
  choose.onclick = () => {
    if (!usable()) return
    selecting = !selecting
    refresh()
  }

  function update() {
    const clamp = (v, range) => Math.min(range, Math.max(-range, v))
    const fit = Math.min(media.clientWidth / img.naturalWidth, media.clientHeight / img.naturalHeight)
    if (!Number.isFinite(fit) || fit <= 0) return
    x = clamp(x, Math.max(0, (img.naturalWidth * fit * scale - media.clientWidth) / 2))
    y = clamp(y, Math.max(0, (img.naturalHeight * fit * scale - media.clientHeight) / 2))
    img.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')'
  }
  function zoom(factor, dx = 0, dy = 0, shiftX = 0, shiftY = 0) {
    const next = Math.min(16, Math.max(1, scale * factor))
    x = dx + (x - dx) * next / scale + shiftX
    y = dy + (y - dy) * next / scale + shiftY
    scale = next
    update()
  }
  function clearPointers() {
    for (const pointer of pointers.keys()) {
      if (img.hasPointerCapture(pointer)) img.releasePointerCapture(pointer)
    }
    pointers.clear()
    moved = false
  }
  function show(next) {
    clearPointers()
    selecting = false
    index = next
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
    img.src = maps[index]
    img.alt = tabs[index].textContent
    scale = 1
    x = y = 0
    img.style.transform = ''
    refresh()
    update()
  }
  function open() {
    if (archive.open) return
    archive.showModal()
    notified = true
    onOpen?.()
    show(0)
  }
  function finishClose() {
    if (archive.open || !notified) return
    notified = false
    clearPointers()
    selecting = false
    refresh()
    onClose?.()
  }
  function close() {
    if (!archive.open) return
    archive.close()
    finishClose()
  }
  function toggle() {
    if (archive.open) close()
    else open()
  }

  function destination(clientX, clientY) {
    if (!usable() || !img.complete || !img.naturalWidth || !img.naturalHeight ||
        img.currentSrc !== new URL(maps[0],document.baseURI).href) return
    const viewport = media.getBoundingClientRect()
    const rect = img.getBoundingClientRect()
    if (!(clientX >= viewport.left && clientX < viewport.right &&
        clientY >= viewport.top && clientY < viewport.bottom)) return
    // The CSS transform also scales the object-fit letterboxing. Start from
    // the actual transformed box, then invert contain fit, pan and zoom.
    const fit = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
    const width = img.naturalWidth * fit, height = img.naturalHeight * fit
    const u = (clientX - rect.left - (rect.width - width) / 2) / width
    const v = (clientY - rect.top - (rect.height - height) / 2) / height
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return
    const east = u*planWidth, south = v*planHeight
    if (Number.isFinite(east) && Number.isFinite(south)) return [east,south]
  }
  function teleport(clientX,clientY) {
    const point = destination(clientX,clientY)
    if (!point) return
    if (onTeleport(...point) === true) close()
    else refresh('这里不适合落脚。请尝试附近的道路或空地。')
  }

  document.querySelector('#minimap').onclick = open
  document.querySelector('#close').onclick = close
  archive.onclick = event => { if (event.target === archive) close() }
  archive.addEventListener('close',finishClose)
  tabs.forEach((button, i) => { button.onclick = () => show(i) })
  img.onload = update
  new ResizeObserver(update).observe(media)
  img.onpointerdown = event => {
    if (event.button !== 0 || pointers.size >= 2) return
    const {pointerId,clientX,clientY} = event
    img.setPointerCapture(pointerId)
    if (!pointers.size) moved = false
    else moved = true
    pointers.set(pointerId,{x:clientX,y:clientY})
  }
  img.onpointermove = event => {
    const {pointerId,clientX,clientY} = event
    const here = pointers.get(pointerId)
    if (!here) return
    const dx = clientX - here.x, dy = clientY - here.y
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== pointerId)[1]
      const before = Math.hypot(here.x-other.x,here.y-other.y)
      const after = Math.hypot(clientX-other.x,clientY-other.y)
      const rect = media.getBoundingClientRect()
      zoom(after/Math.max(1,before),
        (here.x+other.x)/2-rect.left-rect.width/2,
        (here.y+other.y)/2-rect.top-rect.height/2, dx/2, dy/2)
    } else {
      // Keep the original contact point until the motion is a real drag.
      if (!moved && Math.hypot(dx,dy) < 7) return
      moved = true
      x += dx
      y += dy
      update()
    }
    here.x = clientX
    here.y = clientY
  }
  img.onpointerup = event => {
    const last = pointers.get(event.pointerId)
    if (!last) return
    const tap = pointers.size === 1 && !moved &&
      Math.hypot(event.clientX-last.x,event.clientY-last.y) < 7
    pointers.delete(event.pointerId)
    if (tap && selecting && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      teleport(event.clientX,event.clientY)
    }
  }
  img.onpointercancel = img.onlostpointercapture = event => { pointers.delete(event.pointerId) }
  img.oncontextmenu = event => {
    if (index !== 0 || !archive.open) return
    event.preventDefault()
    if (event.button !== 2 || event.pointerType === 'touch' || pointers.size) return
    teleport(event.clientX,event.clientY)
  }
  img.ondblclick = () => {
    if (!selecting) zoom(scale > 1 ? 1 / scale : 2.5)
  }
  img.onwheel = event => {
    event.preventDefault()
    const rect = media.getBoundingClientRect()
    zoom(Math.exp(-event.deltaY * 0.002), event.clientX - rect.x - rect.width / 2,
      event.clientY - rect.y - rect.height / 2)
  }
  tools.firstElementChild.onclick = () => zoom(1.45)
  tools.lastElementChild.onclick = () => zoom(1 / 1.45)
  return {open,close,toggle,isOpen:() => archive.open,refresh}
}
