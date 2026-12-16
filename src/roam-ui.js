import './roam-ui.css'
import { createElement, Footprints, Bike, Eye, X, ChevronsUp, ArrowUp, CirclePause, Laugh, Mouse, Waves } from 'lucide'

// The viewer owns the pose and mode transitions. The HUD only reports intent:
// trying to mount a bicycle, for example, is not proof that it succeeded.
export function createRoamUI({ canvas, onEnter, onExit, onView, onBike, onLaugh, onSummon, onLook, onMap }) {
  const app = canvas.closest('#app')
  const abort = new AbortController()
  const listen = (node, name, handler, capture = false) =>
    node.addEventListener(name, handler, { signal: abort.signal, capture })
  const keys = new Set()
  const state = { active: false, firstPerson: false, riding: false, nearbyBike: true,
    swimming: false, mapOpen: false, speed: 0 }
  const supportsLock = typeof canvas.requestPointerLock === 'function' &&
    typeof document.exitPointerLock === 'function'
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
      <button id="roam-lock" type="button" aria-label="锁定鼠标以转动视角" aria-pressed="false"><span>锁定鼠标</span></button>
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
  const laugh=get('laugh'),summon=get('summon'),toast=get('toast'), lock=get('lock')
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
  lock.prepend(createElement(Mouse))
  lock.hidden = !supportsLock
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
  let lockPending = false, wasLocked = false, justUnlocked = -Infinity
  const locked = () => document.pointerLockElement === canvas
  const blocked = () => state.mapOpen || !!app.querySelector('dialog[open]')

  function refreshHelp() {
    const guide = state.riding ? 'W 踩踏 · S 刹车／倒退 · A/D 转向'
      : state.swimming ? 'WASD 游泳' : 'WASD 移动'
    const space = state.riding ? ' · 空格 刹车' : state.swimming ? '' : ' · 空格 跳跃'
    const pointer = locked() ? ' · Esc 释放鼠标'
      : supportsLock ? ' · 点击锁定／拖动视角' : ' · 拖动视角'
    help.textContent = guide + ' · Shift 加速' + space + pointer + (onMap ? ' · M 地图' : '')
  }
  function lockFailed() {
    if (!lockPending) return
    lockPending = false
    if (state.active && !blocked()) announce('无法锁定鼠标，仍可拖动看四周')
  }
  function requestPointer() {
    if (!state.active || blocked() || !supportsLock || lockPending || locked()) return
    lockPending = true
    try {
      // Older implementations return undefined and report via events.
      const result = canvas.requestPointerLock()
      result?.catch?.(lockFailed)
    } catch {
      lockFailed()
    }
  }
  listen(lock, 'click', () => {
    lock.blur()
    if (locked()) releasePointer()
    else requestPointer()
  })
  listen(document, 'pointerlockerror', lockFailed)
  listen(document, 'pointerlockchange', () => {
    lockPending = false
    const captured = locked()
    if (captured && (!state.active || blocked() || document.hidden || !document.hasFocus())) {
      releasePointer()
      return
    }
    if (wasLocked && !captured) justUnlocked = performance.now()
    wasLocked = captured
    clearInput()
    hud.toggleAttribute('data-pointer-locked', captured)
    lock.setAttribute('aria-pressed', captured)
    lock.setAttribute('aria-label', captured ? '释放鼠标' : '锁定鼠标以转动视角')
    lock.querySelector('span').textContent = captured ? '鼠标已锁定' : '锁定鼠标'
    refreshHelp()
  })
  listen(document, 'mousemove', e => {
    if (state.active && !blocked() && locked() && (e.movementX || e.movementY)) {
      onLook(e.movementX, e.movementY)
    }
  })
  listen(canvas, 'contextmenu', e => {
    if (state.active && locked()) e.preventDefault()
  })

  const shortcuts = { KeyV: onView, KeyF: () => { if (!bike.disabled) onBike() },
    KeyH:callLaugh, KeyB:callSummon }
  const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft',
    'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'])
  listen(window, 'keydown', e => {
    if (!state.active || e.isComposing || e.altKey || e.metaKey || e.ctrlKey ||
        e.target?.isContentEditable || e.target?.matches?.('input, textarea, select')) return
    if (e.code === 'KeyM' && onMap) {
      if (blocked() && !state.mapOpen) return
      e.preventDefault()
      if (!e.repeat) {
        releasePointer()
        onMap()
      }
      return
    }
    if (e.code === 'Escape') {
      if (blocked()) return // Let an open dialog's own Escape handler close it.
      e.preventDefault()
      if (!e.repeat) {
        // The browser normally handles Escape before dispatching a key. Some
        // hosts also dispatch it, before or just after pointerlockchange.
        if (locked() || lockPending) releasePointer()
        else if (performance.now() - justUnlocked > 160) onExit()
      }
      return
    }
    if (blocked()) return
    if (shortcuts[e.code]) {
      e.preventDefault()
      if (!e.repeat) shortcuts[e.code]()
    } else if (movement.has(e.code)) {
      if (e.code === 'Space' && !state.riding && !state.swimming && e.target.closest?.('button')) return
      e.preventDefault()
      if (e.code === 'Space' && !state.riding && !e.repeat) jump = true
      keys.add(e.code)
    }
  })
  listen(window, 'keyup', e => keys.delete(e.code))

  // Keep the joystick, camera and action buttons independent during multitouch.
  function track(element, start, move, end) {
    listen(element, 'pointerdown', e => {
      if (!state.active || blocked() || e.button !== 0 || start(e) === false) return
      e.preventDefault()
      element.setPointerCapture(e.pointerId)
    })
    if (move) listen(element, 'pointermove', move)
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(element, type, end)
  }
  track(canvas, e => {
    if (look || locked()) return false
    look = { id: e.pointerId, x: e.clientX, y: e.clientY, pressedX: e.clientX,
      pressedY: e.clientY, mouse: e.pointerType === 'mouse', drag: false }
  }, e => {
    if (look?.id !== e.pointerId || blocked()) return
    look.drag ||= Math.hypot(e.clientX - look.pressedX, e.clientY - look.pressedY) > 4
    onLook(e.clientX - look.x, e.clientY - look.y)
    look.x = e.clientX
    look.y = e.clientY
  }, e => {
    if (look?.id !== e.pointerId) return
    const click = e.type === 'pointerup' && look.mouse && !look.drag
    look = null
    if (click) requestPointer()
  })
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

  function clearInput() {
    keys.clear()
    const capture = look?.id
    look = null
    jump = false
    if (capture != null && canvas.hasPointerCapture(capture)) canvas.releasePointerCapture(capture)
    const stickCapture = stickId
    releaseStick()
    if (stickCapture != null && stick.hasPointerCapture(stickCapture)) stick.releasePointerCapture(stickCapture)
    for (const [button,id] of held) {
      button.classList.remove('held')
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id)
    }
    held.clear()
  }
  function releasePointer() {
    lockPending = false
    if (locked()) document.exitPointerLock()
    clearInput()
  }
  const reset = releasePointer
  listen(window, 'blur', reset)
  listen(document, 'visibilitychange', reset)
  function readInput() {
    if (blocked()) {
      clearInput()
      return { forward: 0, right: 0, sprint: false, brake: !!state.riding, jump: false }
    }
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
    const { active, firstPerson, riding, nearbyBike, mustStop, canEmote, laughing, backing,
      swimming, mapOpen } = state
    Object.assign(state, next)
    if (mapOpen !== state.mapOpen && state.mapOpen) releasePointer()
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
    if (!active || riding !== state.riding || swimming !== state.swimming) {
      jump = false
      const verb = state.riding ? '刹车' : state.swimming ? '攀岸' : '跳跃'
      refreshHelp()
      action.replaceChildren(createElement(state.riding ? CirclePause : state.swimming ? Waves : ArrowUp), verb)
      hud.toggleAttribute('data-swimming', !!state.swimming)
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
  return { setState, readInput, reset, releasePointer, dispose, announce }
}
