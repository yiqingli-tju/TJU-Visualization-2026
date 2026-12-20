import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { clamp, lerp, type Screen, type timeGeometry } from './geometry'
import type { Passage, Material } from './model'

type Timeline = ReturnType<typeof timeGeometry>
type Drag = {
  pointer: number
  x: number
  y: number
  level: number
  grip: boolean
  mode?: 'time' | 'spread'
  node: HTMLElement
}
const smooth = (v: number) => v * v * (3 - 2 * v)
export function useMotion(
  trip: Ref<Passage>,
  index: Ref<number>,
  screen: Ref<Screen>,
  box: Ref<HTMLElement | undefined>,
  choose: (index: number) => void,
) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const amount = ref(0),
    expanded = ref(false)
  const moving = ref(false)
  const cursorX = ref<number>()
  const between = ref<{ lo: number; hi: number; t: number }>()
  const preview = ref<number>()
  const active = computed(() => preview.value ?? index.value)
  const initial = () => trip.value.moments.map((_, i) => Number(i === active.value))
  const weights = shallowRef<number[]>(initial())
  const inspecting = ref<Material>()
  let gesture: Drag | undefined
  let releaseDelay = 0,
    at = 0
  let lastDrag = -Infinity
  function tween(duration: number, paint: (t: number) => void) {
    if (reduced.matches) {
      paint(1)
      return 0
    }
    const start = performance.now()
    let frame = 0
    const tick = (time: number) => {
      const t = clamp((time - start) / duration, 0, 1)
      paint(smooth(t))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }
  let stopFocus: ReturnType<typeof tween> = 0,
    stopLayer: ReturnType<typeof tween> = 0
  watch([trip, active], ([journey], [prev]) => {
    if (stopFocus) stopFocus()
    if (between.value && journey.id === prev.id) return
    const start = weights.value,
      end = initial()
    if (journey.id !== prev.id || start.length !== end.length) {
      weights.value = end
      return
    }
    if (start.every((n, i) => n === end[i])) return
    stopFocus = tween(410, (t) => {
      weights.value = start.map((v, i) => lerp(v, end[i], t))
    })
  })
  function clear() {
    window.clearTimeout(releaseDelay)
    inspecting.value = undefined
  }
  function spread(open: boolean) {
    clear()
    if (stopLayer) stopLayer()
    const from = amount.value,
      target = Number(open)
    expanded.value = open
    stopLayer = tween(550 * Math.max(0.33, Math.abs(target - from)), (t) => {
      amount.value = lerp(from, target, t)
    })
  }
  function nudge(d: number) {
    if (stopLayer) stopLayer()
    amount.value = clamp(amount.value + d, 0, 1)
    expanded.value = amount.value > 0.03
  }
  function start(e: PointerEvent, grip = false) {
    if (!e.isPrimary || e.button !== 0 || gesture || !box.value) return
    if (
      !grip &&
      (e.target as Element).closest('button:not(.moment), input, .daily-field, .desk-name, .skip-drag')
    )
      return
    clear()
    const node = e.currentTarget as HTMLElement
    gesture = { pointer: e.pointerId, x: e.clientX, y: e.clientY, level: amount.value, grip, node }
    if (grip) node.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent, line: Timeline) {
    const g = gesture
    if (!g || e.pointerId !== g.pointer || !box.value) return
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y
    if (!g.mode && Math.hypot(dx, dy) > 5) {
      g.mode = g.grip || Math.abs(dy) > Math.abs(dx) ? 'spread' : 'time'
      g.node.setPointerCapture(e.pointerId)
      moving.value = true
      if (g.mode === 'spread' && stopLayer) stopLayer()
    }
    if (g.mode === 'spread')
      amount.value = clamp(
        g.level - dy / (box.value.getBoundingClientRect().height * (g.grip ? 0.19 : 0.32)),
        0,
        1,
      )
    if (g.mode === 'time') {
      const bounds = box.value.getBoundingClientRect()
      const x = ((e.clientX - bounds.left) * screen.value.w) / Math.max(1, bounds.width)
      if (stopFocus) stopFocus()
      const ticks = line.stamps
      cursorX.value = clamp(x, ticks[0].x, ticks[ticks.length - 1].x)
      const hi = Math.max(
        0,
        ticks.findIndex((t) => t.x >= cursorX.value!),
      )
      const lo = Math.max(0, hi - 1)
      const t = hi === lo ? 0 : (cursorX.value - ticks[lo].x) / (ticks[hi].x - ticks[lo].x)
      between.value = { lo, hi, t }
      weights.value = ticks.map((_, i) => (i === lo ? 1 - t : i === hi ? t : 0))
      preview.value = t > 0.5 ? hi : lo
    }
  }
  function end(e: PointerEvent) {
    const g = gesture
    if (!g || e.pointerId !== g.pointer) return
    const cancel = e.type !== 'pointerup'
    gesture = undefined
    moving.value = false
    if (g.node.hasPointerCapture(e.pointerId)) g.node.releasePointerCapture(e.pointerId)
    if (!g.mode) return
    lastDrag = performance.now()
    if (g.mode === 'spread') {
      if (cancel) amount.value = g.level
      if (amount.value < 0.035) amount.value = 0
      if (amount.value > 0.965) amount.value = 1
      expanded.value = amount.value > 0
    }
    cursorX.value = undefined
    between.value = undefined
    if (g.mode === 'time') {
      const nearest = cancel ? index.value : (preview.value ?? index.value)
      const from = weights.value
      stopFocus = tween(140, (t) => {
        weights.value = from.map((v, i) => lerp(v, Number(i === nearest), t))
      })
    }
    if (!cancel && preview.value !== undefined && index.value !== preview.value) choose(preview.value)
    preview.value = undefined
  }
  function stopClick(e: MouseEvent) {
    if (e.detail > 0 && performance.now() - lastDrag < 220) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }
  function press(source: Material, e?: PointerEvent) {
    if (gesture) return
    if (e) {
      if (!e.isPrimary || e.button !== 0) return
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    }
    clear()
    at = performance.now()
    inspecting.value = source
  }
  function release(source: Material) {
    if (inspecting.value !== source) return
    if (performance.now() - at < 210) releaseDelay = window.setTimeout(clear, 1200)
    else clear()
  }
  function keys(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.closest('.daily-field,.desk-name')) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      choose(clamp(active.value + (e.key === 'ArrowRight' ? 1 : -1), 0, trip.value.moments.length - 1))
    } else if (['ArrowUp', 'ArrowDown', 'Escape'].includes(e.key)) {
      e.preventDefault()
      if (inspecting.value) clear()
      else spread(e.key === 'ArrowUp')
    }
  }
  function resetDrag() {
    clear()
    if (gesture?.mode === 'spread') amount.value = gesture.level
    between.value = undefined
    cursorX.value = undefined
    gesture = undefined
    moving.value = false
    preview.value = undefined
  }
  window.addEventListener('blur', resetDrag)
  onBeforeUnmount(() => {
    clear()
    if (stopFocus) stopFocus()
    if (stopLayer) stopLayer()
    window.removeEventListener('blur', resetDrag)
  })
  return {
    amount,
    cursorX,
    nudge,
    expanded,
    active,
    moving,
    weights,
    inspecting,
    spread,
    start,
    move,
    end,
    press,
    release,
    clear,
    keys,
    stopClick,
  }
}
