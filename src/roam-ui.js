import './roam-ui.css'
import { createElement, Footprints, Bike, Eye, X, ChevronsUp, ArrowUp, CirclePause, Laugh } from 'lucide'

// The viewer owns the pose and mode transitions. The HUD only reports intent:
// trying to mount a bicycle, for example, is not proof that it succeeded.
export function createRoamUI({ canvas, onEnter, onExit, onView, onBike, onLaugh, onSummon, onLook }) {
  const app = canvas.closest('#app')
  const abort = new AbortController()
  const listen = (node, name, handler, capture = false) =>
    node.addEventListener(name, handler, { signal: abort.signal, capture })
  const keys = new Set()
  const state = { active: false, firstPerson: false, riding: false, nearbyBike: true, speed: 0 }
  const hud = document.createElement('section')
  hud.id = 'roam-hud'
  hud.hidden = true
  hud.setAttribute('aria-label', '奶蛙漫游')
  hud.innerHTML = `
    <div id="roam-help"></div>
    <div id="roam-bar" class="panel">
      <div class="roam-readout"><strong id="roam-speed">0</strong> km/h</div>
      <button id="roam-view"><span></span><kbd>V</kbd></button>
      <button id="roam-bike"><span></span><kbd>F</kbd></button>
      <button id="roam-exit" aria-label="退出漫游"><span>退出</span><kbd>Esc</kbd></button>
    </div>
    <div id="roam-extras" class="panel" aria-label="漫游动作">
      <button id="roam-laugh" aria-label="捧腹大笑"><span>大笑</span><kbd>H</kbd></button>
      <button id="roam-summon" aria-label="召唤小蓝车"><span>召车</span><kbd>B</kbd></button>
    </div>
    <div id="roam-toast" role="status" hidden></div>
    <div id="roam-stick" aria-label="移动摇杆" role="group"><div></div></div>
    <div class="roam-actions">
      <button id="roam-sprint">加速</button>
      <button id="roam-action"><span></span></button>
    </div>`
  app.append(hud)
  const enter = document.createElement('button')
  enter.id = 'roam-enter'
  enter.append(createElement(Footprints), '奶蛙漫游')
  app.querySelector('#tour').before(enter)
  const get = name => hud.querySelector('#roam-' + name)
  const view = get('view'), bike = get('bike'), exit = get('exit')
  const speed = get('speed'), help = get('help')
  const laugh=get('laugh'),summon=get('summon'),toast=get('toast')
  let toastTimer
  function announce(message) {
    clearTimeout(toastTimer)
    toast.textContent=message
    toast.hidden=false
    toastTimer=setTimeout(() => { toast.hidden=true },2300)
  }
  const stick = get('stick'), sprint = get('sprint'), action = get('action')
  view.prepend(createElement(Eye))
  bike.prepend(createElement(Bike))
  exit.prepend(createElement(X))
  sprint.prepend(createElement(ChevronsUp))
  laugh.prepend(createElement(Laugh))
  summon.prepend(createElement(Bike))
  const callLaugh=() => { if (!laugh.disabled) onLaugh() }
  const callSummon=() => { if (!summon.disabled) onSummon() }
  for (const [button, run] of [[enter,onEnter],[exit,onExit],[view,onView],[bike,onBike],
      [laugh,callLaugh],[summon,callSummon]]) {
    listen(button, 'click', e => {
      if (e.detail) button.blur() // Don't let a later Space repeat a mouse click.
      run()
    })
  }

  let jump = false, look, stickId, stickX = 0, stickY = 0
  const held = new Map()
  const shortcuts = { KeyV: onView, KeyF: () => { if (!bike.disabled) onBike() },
    KeyH:callLaugh, KeyB:callSummon, Escape:onExit }
  const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft',
    'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'])
  listen(window, 'keydown', e => {
    if (!state.active || e.isComposing || e.altKey || e.metaKey || e.ctrlKey ||
        e.target?.isContentEditable || e.target?.matches?.('input, textarea, select') ||
        app.querySelector('dialog[open]')) return
    if (shortcuts[e.code]) {
      e.preventDefault()
      if (!e.repeat) shortcuts[e.code]()
    } else if (movement.has(e.code)) {
      if (e.code === 'Space' && !state.riding && e.target.closest?.('button')) return
      e.preventDefault()
      if (e.code === 'Space' && !state.riding && !e.repeat) jump = true
      keys.add(e.code)
    }
  })
  listen(window, 'keyup', e => keys.delete(e.code))

  // Keep the joystick, camera and action buttons independent during multitouch.
  function track(element, start, move, end) {
    listen(element, 'pointerdown', e => {
      if (!state.active || e.button !== 0 || start(e) === false) return
      e.preventDefault()
      element.setPointerCapture(e.pointerId)
    })
    if (move) listen(element, 'pointermove', move)
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(element, type, end)
  }
  track(canvas, e => {
    if (look) return false
    look = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }, e => {
    if (look?.id !== e.pointerId) return
    onLook(e.clientX - look.x, e.clientY - look.y)
    look.x = e.clientX
    look.y = e.clientY
  }, e => { if (look?.id === e.pointerId) look = null })
  listen(canvas, 'dblclick', e => {
    if (state.active) e.stopImmediatePropagation()
  }, true)
  function steer(e) {
    if (e.pointerId !== stickId) return
    const rect = stick.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2
    const y = e.clientY - rect.top - rect.height / 2
    const range = rect.width * 0.31
    const r = Math.hypot(x, y)
    const gain = r < 4 ? 0 : 1 / Math.max(r, range)
    stickX = x * gain
    stickY = -y * gain
    stick.firstElementChild.style.transform = `translate(${stickX * range}px, ${-stickY * range}px)`
  }
  function releaseStick() {
    stickId = undefined
    stickX = stickY = 0
    stick.firstElementChild.style.transform = ''
  }
  track(stick, e => {
    if (stickId != null) return false
    stickId = e.pointerId
    steer(e)
  }, steer, e => { if (stickId === e.pointerId) releaseStick() })
  for (const button of [sprint, action]) {
    track(button, e => {
      if (held.has(button)) return false
      held.set(button, e.pointerId)
      button.classList.add('held')
      if (button === action && !state.riding) jump = true
    }, null, e => {
      if (held.get(button) !== e.pointerId) return
      held.delete(button)
      button.classList.remove('held')
    })
  }

  function reset() {
    keys.clear()
    look = null
    jump = false
    releaseStick()
    for (const button of held.keys()) button.classList.remove('held')
    held.clear()
  }
  listen(window, 'blur', reset)
  listen(document, 'visibilitychange', reset)
  function readInput() {
    const axis = v => Math.min(1, Math.max(-1, v))
    const pressed = (a, b) => Number(keys.has(a) || keys.has(b))
    const input = {
      forward: axis(stickY + pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')),
      right: axis(stickX + pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')),
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || held.has(sprint),
      brake: state.riding && (keys.has('Space') || held.has(action)),
      jump,
    }
    jump = false
    return input
  }
  function setState(next) {
    const { active, firstPerson, riding, nearbyBike, mustStop, canEmote, laughing, backing } = state
    Object.assign(state, next)
    if (active !== state.active) {
      reset()
      hud.hidden = !state.active
      app.classList.toggle('roaming', state.active)
      enter.setAttribute('aria-pressed', state.active)
    }
    if (!state.active) {
      clearTimeout(toastTimer)
      toast.hidden=true
      return
    }
    if (!active || canEmote!==state.canEmote || laughing!==state.laughing) {
      summon.disabled=!state.canEmote
      laugh.disabled=!state.canEmote || state.laughing
      laugh.setAttribute('aria-pressed',!!state.laughing)
    }
    if (!active || firstPerson !== state.firstPerson) {
      hud.toggleAttribute('data-first-person',state.firstPerson)
      view.setAttribute('aria-pressed', state.firstPerson)
      view.querySelector('span').textContent = state.firstPerson ? '第三人称' : '第一人称'
    }
    if (!active || riding !== state.riding || nearbyBike !== state.nearbyBike || mustStop !== state.mustStop) {
      bike.disabled = state.riding ? !!state.mustStop : !state.nearbyBike
      bike.setAttribute('aria-pressed', state.riding)
      bike.querySelector('span').textContent = state.riding
        ? bike.disabled ? '刹车后下车' : '下车'
        : bike.disabled ? '靠近小蓝车' : '骑小蓝车'
    }
    if (!active || riding !== state.riding) {
      jump = false
      const verb = state.riding ? '刹车' : '跳跃'
      help.textContent = (state.riding ? 'W 踩踏 · S 刹停／长按倒退 · A/D 转向' : 'WASD 移动') +
        ' · Shift 加速 · 空格' + verb + ' · 拖动看四周'
      action.replaceChildren(createElement(state.riding ? CirclePause : ArrowUp), verb)
    }
    if (!active || backing!==state.backing) hud.toggleAttribute('data-backing',!!state.backing)
    const kmh = String(Math.round(Math.abs(state.speed) * 3.6))
    if (speed.textContent !== kmh) speed.textContent = kmh
  }
  function dispose() {
    reset()
    abort.abort()
    clearTimeout(toastTimer)
    app.classList.remove('roaming')
    enter.remove()
    hud.remove()
  }
  return { setState, readInput, reset, dispose, announce }
}
