import './style.css'
import { Vector3 } from 'three'
import {
  createElement, MapPin, LocateFixed, Minus, Plus, Maximize, Minimize, Search,
  BookOpen, Landmark, School, Building2, GraduationCap, Cpu, Volleyball, Waves,
  Hospital, Utensils, Scan, Play, Square, Map, Maximize2, X, ChevronRight, Trees, Route,
} from 'lucide'
import { viewer } from './viewer.js'
import { places, views, closeups } from './places.js'
import { setupArchive, minimap } from './map.js'
import { createRoamUI } from './roam-ui.js'

const $ = selector => document.querySelector(selector)
const icons = {
  MapPin, LocateFixed, Minus, Plus, Maximize, Minimize, Search, BookOpen, Landmark,
  School, Building2, GraduationCap, Cpu, Volleyball, Waves, Hospital, Utensils, Scan,
  Play, Square, Map, Maximize2, X, ChevronRight, Trees, Route,
}
const icon = name => createElement(icons[name])
document.querySelectorAll('[data-icon]').forEach(el => el.append(icon(el.dataset.icon)))
const viewButtons = document.querySelectorAll('nav [data-view]')
const compass = $('#compass span')
const markers = $('#labels')
const query = $('#query')
const results = $('#matches')
const tour = $('#tour')
let active, map, campus

function selectView(name) {
  viewButtons.forEach(el => el.setAttribute('aria-pressed', el.dataset.view === name))
  active = undefined
}

function focusPlace(place) {
  selectView(null)
  active = place
  markers.hidden = false
  setTagState()
  if (place.id) campus.fly(closeups[place.id])
  else campus.focus(place.x, place.z, place.distance, place.y)
  closeSearch()
}

const labels = places.map(place => {
  const label = document.createElement('button')
  label.className = 'label'
  const badge = document.createElement('span')
  badge.append(icon(place.icon))
  label.append(badge, place.name)
  label.onclick = () => focusPlace(place)
  markers.append(label)
  return { place, label, point: new Vector3(place.x, place.y, place.z) }
})

const projected = new Vector3()
function renderUI(camera, [cx, cz, distance, heading], roaming = false) {
  compass.style.transform = 'rotate(' + (180 - heading) + 'deg)'
  map(cx, cz, heading)
  if (roaming || markers.hidden) return

  const w = innerWidth, h = innerHeight
  const mobile = w <= 700
  const placed = []
  const limit = mobile ? 4 : Math.min(8, Math.ceil(w / 200))
  const pad = mobile ? 65 : 77
  const visible = new Set()
  const candidates = labels.map(item => {
    const {place, point} = item
    const offset = Math.hypot(place.x - cx, place.z - cz)
    projected.copy(point).project(camera)
    item.x = (1 + projected.x) * w * 0.5
    item.y = (1 - projected.y) * h * 0.5
    item.depth = projected.z
    item.priority = place === active ? -1 : offset / distance + place.index * 0.056
    return item
  }).sort((a, b) => a.priority - b.priority)
  for (const {place, label, x, y, depth} of candidates) {
    if (placed.length === limit) break
    if (place.id && !['pool', 'north-gate', 'bridge', 'east-gate'].includes(place.id) && active !== place && distance > 560) continue
    if (distance < 210 && active && active !== place) continue
    const headerSpace = !mobile && x > 380 && x < w - 425 ? 85 : (mobile ? 126 : 146)
    if (depth < 0 || depth >= 1 || x < pad || x > w - pad || y < headerSpace || y > h - 82) continue
    if (x > w - 122 && y > h - 381 || x < 232 && y > h - 172) continue
    if (placed.some(p => Math.abs(p.x - x) < (mobile ? 123 : 166) && Math.abs(p.y - y) < (mobile ? 78 : 95))) continue
    label.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, -100%)'
    label.classList.toggle('selected', active === place)
    placed.push({x, y})
    visible.add(label)
  }
  labels.forEach(({label}) => { label.hidden = !visible.has(label) })
  $('#loading')?.remove()
}

function setTagState() {
  $('#tags').setAttribute('aria-label', markers.hidden ? '显示地标' : '隐藏地标')
  $('#tags').setAttribute('aria-pressed', !markers.hidden)
}
function moveTo(name) {
  campus.fly(views[name])
  selectView(name)
}
function setTour(playing) {
  tour.querySelector('svg').replaceWith(icon(playing ? 'Square' : 'Play'))
  tour.querySelector('b').textContent = playing ? '停止漫游' : '自动漫游'
  tour.setAttribute('aria-pressed', playing)
}

function showSearch() {
  const normalize = str => str.toLowerCase().replaceAll(/\s/g, '')
  const q = normalize(query.value)
  const filtered = places.filter(p => normalize(p.name + p.alias).includes(q))
  results.replaceChildren()
  for (const place of filtered) {
    const el = document.createElement('button')
    el.append(icon(place.icon), place.name, icon('ChevronRight'))
    el.onclick = () => focusPlace(place)
    results.append(el)
  }
  if (!filtered.length) results.textContent = '未找到相关地点'
  results.hidden = false
  $('.search').classList.add('open')
}
function closeSearch() {
  query.value = ''
  query.blur()
  results.hidden = true
  $('.search').classList.remove('open')
}

function bindControls(plan) {
  $('#tags').onclick = () => {
    markers.hidden = !markers.hidden
    setTagState()
    campus.invalidate()
  }
  $('#compass').onclick = campus.north
  $('#reset').onclick = () => moveTo('overview')
  $('#closer').onclick = () => campus.zoom(0.72)
  $('#further').onclick = () => campus.zoom(1 / 0.72)
  viewButtons.forEach(button => { button.onclick = () => moveTo(button.dataset.view) })
  tour.onclick = () => {
    selectView(null)
    setTour(true)
    campus.tour()
  }
  $('#start-search').onclick = () => {
    showSearch()
    query.focus()
  }
  query.onfocus = query.oninput = showSearch
  $('#clear-search').onclick = closeSearch
  $('.search').onkeydown = e => {
    if (e.isComposing) return
    if (e.key === 'Enter' && e.target === query) results.firstElementChild?.click()
    if (e.key === 'Escape') closeSearch()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (e.key === 'ArrowDown') (e.target === query ? results.firstElementChild : e.target.nextElementSibling)?.focus()
      else (e.target.previousElementSibling || query).focus()
    }
  }
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.search')) closeSearch()
  })

  const full = $('#fullscreen')
  if (!document.fullscreenEnabled) full.hidden = true
  full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () => {
    const expanded = !!document.fullscreenElement
    full.replaceChildren(icon(expanded ? 'Minimize' : 'Maximize'))
    full.setAttribute('aria-label', expanded ? '退出全屏' : '全屏')
  }
  const archive = setupArchive({
    onOpen: () => { campus.stop(); campus.setRoamMap(true) },
    onClose: () => campus.setRoamMap(false),
    canTeleport: campus.isRoaming,
    onTeleport: campus.teleportRoam,
    campusMap: map,
    planWidth: plan.naturalWidth,
    planHeight: plan.naturalHeight,
  })
  window.addEventListener('keydown', event => {
    if (campus.isRoaming() || event.code !== 'KeyM' || event.repeat || event.isComposing ||
        event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest?.('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    archive.toggle()
  })
  campus.useRoamUI(createRoamUI({
    canvas: $('#world'),
    onEnter: async () => {
      closeSearch()
      const button = $('#roam-enter')
      button.setAttribute('aria-busy', 'true')
      try {
        await campus.enterRoam()
      } catch (error) {
        console.error(error)
        button.textContent = '重试奶蛙漫游'
      } finally {
        button.removeAttribute('aria-busy')
      }
    },
    onExit: campus.exitRoam,
    onView: campus.toggleRoamView,
    onBike: campus.toggleRide,
    onLaugh: campus.roamLaugh,
    onSummon: campus.roamSummon,
    onLook: campus.roamLook,
    onMap: archive.toggle,
  }))
}

async function init() {
  const plan = new Image()
  plan.src = import.meta.env.BASE_URL + 'plan.jpg'
  await plan.decode()
  map = minimap(plan)
  const locationId = location.hash.slice(1)
  const start = places.find(place => place.id === locationId)
  if (start) {
    selectView(null)
    active = start
  }
  campus = viewer($('#world'), plan, renderUI, () => setTour(false), closeups[start?.id])
  bindControls(plan)
  window.addEventListener('hashchange', () => {
    const destination = places.find(place => place.id === location.hash.slice(1))
    if (destination) focusPlace(destination)
    else moveTo('overview')
  })
}
init().catch(error => {
  console.error(error)
  $('#loading').textContent = '三维场景载入失败，请检查浏览器的 WebGL 2 支持后刷新'
})
