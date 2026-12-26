import { length, normalize, scale } from './core/vector'
import type { PracticeInput } from './slices/combos-powers'
import type { Action } from './slices/skating-puck'

export function controls(reset: () => void, onGesture?: () => void) {
  const keys = new Set<string>()
  let power = false
  let action: Action | undefined
  let stick = { x: 0, y: 0 }
  const pad = document.querySelector<HTMLElement>('#pad')!
  const knob = document.querySelector<HTMLElement>('#knob')!
  let pointer: number | undefined

  function isTitleScreen() {
    return document.body.dataset.screen === 'title'
  }

  function release() {
    pointer = undefined
    stick = { x: 0, y: 0 }
    knob.style.transform = ''
  }

  function restart() {
    onGesture?.()
    keys.clear()
    power = false
    action = undefined
    release()
    reset()
  }

  window.addEventListener('touchstart', () => {
    document.body.classList.add('touch')
    onGesture?.()
  }, { once: true, passive: true })

  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    onGesture?.()
    if (isTitleScreen()) return
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    if (e.repeat) return
    keys.add(e.code)
    if (e.code === 'Space' || e.code === 'KeyL') power = true
    if (e.code === 'KeyZ' || e.code === 'KeyJ') action = 'pass'
    if (e.code === 'KeyX' || e.code === 'KeyK') action = 'shoot'
    if (e.code === 'KeyR') restart()
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => {
    keys.clear()
    power = false
    action = undefined
    release()
  })

  function steer(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    const rect = pad.getBoundingClientRect()
    const range = rect.width * 0.32
    const delta = { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 }
    const distance = length(delta) / range
    stick = scale(normalize(delta), distance < 0.12 ? 0 : Math.min(distance, 1))
    knob.style.transform = `translate(${stick.x * range}px, ${stick.y * range}px)`
  }
  pad.onpointerdown = e => {
    onGesture?.()
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    steer(e)
  }
  pad.onpointermove = steer
  pad.onlostpointercapture = e => { if (pointer === e.pointerId) release() }
  document.querySelector<HTMLButtonElement>('#reset')!.onclick = restart
  document.querySelector<HTMLButtonElement>('#power')!.onpointerdown = () => {
    onGesture?.()
    power = true
  }
  for (const name of ['pass', 'shoot'] as const) {
    document.querySelector<HTMLButtonElement>('#' + name)!.onpointerdown = () => {
      onGesture?.()
      action = name
    }
  }

  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  return (): PracticeInput => {
    if (isTitleScreen()) {
      power = false
      action = undefined
      return {}
    }
    const x = held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA')
    const y = held('ArrowDown', 'KeyS') - held('ArrowUp', 'KeyW')
    const input = { move: x || y ? { x, y } : stick, action, power }
    power = false
    action = undefined
    return input
  }
}
