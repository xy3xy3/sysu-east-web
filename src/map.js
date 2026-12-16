import planUrl from '../assets/map.jpg?url'
import perspectiveUrl from '../assets/广州校区东校园立体地图.jpeg?url'
import amapUrl from '../assets/PixPin_2026-12-13_01-17-19.png?url'
import satelliteUrl from '../assets/PixPin_2026-12-13_01-17-41.png?url'
import { drawBanks } from './landscape.js'
import { places } from './places.js'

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
  const render = (x, z, angle) => {
    render.position = [x,z,angle]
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
  render.terrain = terrain
  return render
}

const navigationPlaces = new Set(['北门','南步码头','兰园 6 号','超算中心','行政会议中心',
  '公共教学楼','图书馆','体育场','中环路天桥','明德园','格致园','慎思园','至善园'])
function paintCampusMap(canvas, source, position) {
  const ctx = canvas.getContext('2d')
  ctx.drawImage(source,0,0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.font = '600 21px system-ui, sans-serif'
  for (const {name,x,z} of places) {
    if (!navigationPlaces.has(name)) continue
    ctx.lineWidth = 5
    ctx.strokeStyle = '#f8fcf5'
    ctx.fillStyle = '#23463d'
    ctx.strokeText(name,x,z)
    ctx.fillText(name,x,z)
  }
  if (position) {
    const [x,z,angle] = position
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate((180+angle)*Math.PI/180)
    ctx.beginPath()
    ctx.moveTo(0,-22)
    ctx.lineTo(12,10)
    ctx.lineTo(0,5)
    ctx.lineTo(-12,10)
    ctx.closePath()
    ctx.fillStyle = '#007c5a'
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
}

export function setupArchive(options = {}) {
  const {
    onOpen, onClose, onTeleport, canTeleport = () => false,
    campusMap, planWidth = 1564, planHeight = 1989,
  } = typeof options === 'function' ? {onOpen:options} : options
  const archive = document.querySelector('#archive')
  const tabs = archive.querySelectorAll('.media-head div button')
  const media = archive.querySelector('.media')
  const img = media.querySelector('img')
  const sheet = media.querySelector('.map-sheet')
  const ownMap = sheet.querySelector('canvas')
  ownMap.width = planWidth
  ownMap.height = planHeight
  const tools = media.querySelector('.group')
  const maps = [null, planUrl, perspectiveUrl, amapUrl, satelliteUrl]
  const pointers = new Map()
  let index = 0, scale = 1, x = 0, y = 0
  let moved = false, selecting = false, notified = false, secondary, lastSecondary
  let lastTouch = -Infinity
  const paper = () => index === 0 ? ownMap : img
  const widthOf = () => index === 0 ? ownMap.width : img.naturalWidth
  const heightOf = () => index === 0 ? ownMap.height : img.naturalHeight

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
      !enabled ? '切到校园地图后可以传送。' :
      selecting ? '点一下目的地；拖动或双指缩放仍可查看地图。' :
      '右键或 Control＋点按可传送。手机先点「点选传送」。'
    sheet.style.cursor = selecting ? 'crosshair' : 'grab'
  }
  choose.onclick = () => {
    if (!usable()) return
    selecting = !selecting
    refresh()
  }

  function update() {
    const clamp = (v, range) => Math.min(range, Math.max(-range, v))
    const fit = Math.min(media.clientWidth / widthOf(), media.clientHeight / heightOf())
    if (!Number.isFinite(fit) || fit <= 0) return
    x = clamp(x, Math.max(0, (widthOf() * fit * scale - media.clientWidth) / 2))
    y = clamp(y, Math.max(0, (heightOf() * fit * scale - media.clientHeight) / 2))
    sheet.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')'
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
      if (sheet.hasPointerCapture(pointer)) sheet.releasePointerCapture(pointer)
    }
    pointers.clear()
    secondary = null
    moved = false
  }
  function show(next) {
    clearPointers()
    selecting = false
    index = next
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
    ownMap.hidden = index !== 0
    img.hidden = index === 0
    if (index !== 0) {
      img.src = maps[index]
      img.alt = tabs[index].textContent
    } else if (campusMap?.terrain) {
      paintCampusMap(ownMap, campusMap.terrain, campusMap.position)
    }
    scale = 1
    x = y = 0
    sheet.style.transform = ''
    refresh()
    update()
  }
  function open() {
    if (archive.open) return
    lastSecondary = null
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
    if (!usable() || !campusMap?.terrain) return
    const viewport = media.getBoundingClientRect()
    const rect = paper().getBoundingClientRect()
    if (!(clientX >= viewport.left && clientX < viewport.right &&
        clientY >= viewport.top && clientY < viewport.bottom)) return
    // The CSS transform also scales the object-fit letterboxing. Start from
    // the actual transformed box, then invert contain fit, pan and zoom.
    const fit = Math.min(rect.width / widthOf(), rect.height / heightOf())
    const width = widthOf() * fit, height = heightOf() * fit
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
  const secondaryInput = event => event.button === 2 || (event.button === 0 && event.ctrlKey)
  function completeSecondary(event) {
    if (!usable() || event.pointerType === 'touch') return
    const point = {x:event.clientX,y:event.clientY,at:performance.now()}
    if (lastSecondary && point.at-lastSecondary.at < 350 &&
        Math.hypot(point.x-lastSecondary.x,point.y-lastSecondary.y) < 8) return
    lastSecondary = point
    teleport(point.x,point.y)
  }
  sheet.ondragstart = event => event.preventDefault()
  sheet.onpointerdown = event => {
    if (event.pointerType === 'touch') lastTouch = performance.now()
    if (event.pointerType !== 'touch' && secondaryInput(event)) {
      if (usable()) {
        event.preventDefault()
        secondary = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false}
      }
      return
    }
    if (event.button !== 0 || pointers.size >= 2) return
    const {pointerId,clientX,clientY} = event
    sheet.setPointerCapture(pointerId)
    if (!pointers.size) moved = false
    else moved = true
    pointers.set(pointerId,{x:clientX,y:clientY})
  }
  sheet.onpointermove = event => {
    const {pointerId,clientX,clientY} = event
    if (secondary?.id === pointerId && Math.hypot(clientX-secondary.x,clientY-secondary.y) > 7)
      secondary.moved = true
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
  sheet.onpointerup = event => {
    if (secondary?.id === event.pointerId) {
      const started = secondary
      secondary = null
      if (!started.moved && Math.hypot(event.clientX-started.x,event.clientY-started.y) <= 7) {
        event.preventDefault()
        completeSecondary(event)
      } else {
        // Some browsers emit contextmenu after pointerup instead of pointerdown.
        lastSecondary = {x:event.clientX,y:event.clientY,at:performance.now()}
      }
      return
    }
    const last = pointers.get(event.pointerId)
    if (!last) return
    const tap = pointers.size === 1 && !moved &&
      Math.hypot(event.clientX-last.x,event.clientY-last.y) < 7
    pointers.delete(event.pointerId)
    if (tap && selecting && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      teleport(event.clientX,event.clientY)
    }
  }
  sheet.onpointercancel = sheet.onlostpointercapture = event => {
    pointers.delete(event.pointerId)
    if (secondary?.id === event.pointerId) secondary = null
  }
  sheet.onpointerleave = () => { secondary = null }
  sheet.oncontextmenu = event => {
    if (!usable()) return
    event.preventDefault()
    // WebKit may send only contextmenu for a trackpad secondary click
    // or report button=0 for Control-click without its native modifier.
    if (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents ||
        performance.now()-lastTouch < 1600 || secondary || (pointers.size && moved)) return
    // A stationary WebKit trackpad click may have started as primary.
    // Drop that capture before handling the actual context-menu signal.
    if (pointers.size) clearPointers()
    completeSecondary(event)
  }
  sheet.ondblclick = () => {
    if (!selecting) zoom(scale > 1 ? 1 / scale : 2.5)
  }
  sheet.onwheel = event => {
    event.preventDefault()
    const rect = media.getBoundingClientRect()
    zoom(Math.exp(-event.deltaY * 0.002), event.clientX - rect.x - rect.width / 2,
      event.clientY - rect.y - rect.height / 2)
  }
  tools.firstElementChild.onclick = () => zoom(1.45)
  tools.lastElementChild.onclick = () => zoom(1 / 1.45)
  return {open,close,toggle,isOpen:() => archive.open,refresh}
}
