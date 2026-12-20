import { ref, computed, onBeforeUnmount, onMounted } from 'vue'

// The right edge is an adjustable viewport into a supporting analysis. The main
// chart never unmounts. Exchanging the contents only occurs at zero exposure.
export function useExpansion() {
  const host = ref<HTMLElement>()
  const tool = ref('desk')
  const amount = ref(0)
  const resizing = ref(false)
  const stack: string[] = []
  const available = ref(window.innerWidth)
  const small = computed(() => available.value < 820)
  const maximum = computed(() =>
    small.value
      ? 0.64
      : Math.max(
          0.34,
          1 - Math.max(Math.min(545, available.value * 0.56), available.value * 0.34) / available.value,
        ),
  )
  const target = () => Math.min(maximum.value, small.value ? 0.5 : 0.525)
  const width = computed(() => Math.max(0, amount.value) * 100 + '%')
  const panelSize = computed(() =>
    small.value ? available.value : Math.max(310, available.value * amount.value),
  )
  const zoom = computed(() => Math.max(0.64, Math.min(1, panelSize.value / 990)))
  const theme = computed(() => ({
    '--exposure': width.value,
    '--desk-scale': small.value
      ? 1
      : Math.max(0.62, Math.min(1, (available.value * (1 - amount.value)) / 845)),
    '--pane-zoom': zoom.value,
  }))
  const sync = () => {
    available.value = host.value?.clientWidth ?? window.innerWidth
    amount.value = Math.min(amount.value, maximum.value)
  }
  onMounted(() => {
    sync()
    window.addEventListener('resize', sync)
  })
  let frame = 0
  function cancel() {
    cancelAnimationFrame(frame)
  }
  function animate(to: number, done?: () => void) {
    cancel()
    const from = amount.value,
      start = performance.now()
    if (from === to || matchMedia('(prefers-reduced-motion:reduce)').matches) {
      amount.value = to
      done?.()
      return
    }
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / Math.max(150, 675 * Math.abs(to - from))))
      amount.value = from + (to - from) * t * t * (3 - 2 * t)
      if (t < 1) frame = requestAnimationFrame(tick)
      else {
        amount.value = to
        done?.()
      }
    }
    frame = requestAnimationFrame(tick)
  }
  function reveal(id: string) {
    if (id === 'desk') {
      animate(0, () => {
        tool.value = 'desk'
      })
      return
    }
    if (tool.value === id) {
      animate(target())
      return
    }
    const enter = () => {
      tool.value = id
      animate(target())
    }
    if (amount.value > 0) animate(0, enter)
    else enter()
  }
  function expand(id: string) {
    if (id === 'desk') stack.length = 0
    else if (tool.value !== id && tool.value !== 'desk') stack.push(tool.value)
    reveal(id)
  }
  function back() {
    reveal(stack.pop() ?? 'desk')
  }
  // Grabbing the label of a chart pulls its own analysis out of that chart.
  // Capture on the stationary outer surface: the label itself moves as the split changes.
  let pull:
    | { id: string; pointer: number; x: number; y: number; initial: number; started: boolean }
    | undefined
  let releasedAt = -Infinity
  function startPull(e: PointerEvent) {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-pull]')
    if (!target || !target.dataset.pull || e.button !== 0 || !e.isPrimary) return
    pull = {
      id: target.dataset.pull,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      initial: amount.value,
      started: false,
    }
  }
  function movePull(e: PointerEvent) {
    if (!pull || e.pointerId !== pull.pointer || !host.value) return
    if (!e.buttons) {
      finishPull(e)
      return
    }
    const distance = small.value ? pull.y - e.clientY : pull.x - e.clientX
    if (!pull.started) {
      if (Math.abs(distance) < 5) return
      cancel()
      host.value.setPointerCapture(e.pointerId)
      if (tool.value !== pull.id) {
        if (tool.value !== 'desk') stack.push(tool.value)
        tool.value = pull.id
        pull.initial = 0
      }
      resizing.value = true
      pull.started = true
    }
    const pixels = pull.initial === 0 ? Math.abs(distance) : distance
    amount.value = Math.min(
      maximum.value,
      Math.max(0, pull.initial + pixels / (small.value ? host.value.clientHeight : host.value.clientWidth)),
    )
  }
  function finishPull(e: PointerEvent) {
    if (!pull || e.pointerId !== pull.pointer) return
    const p = pull
    pull = undefined
    if (!p.started) return
    releasedAt = performance.now()
    resizing.value = false
    if (e.type === 'pointercancel' || amount.value < 0.055) expand('desk')
  }
  function suppress(e: MouseEvent) {
    if (e.detail && performance.now() - releasedAt < 200) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }
  let drag: { pointer: number; offset: number; v: number; extent: number } | undefined
  function begin(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || !host.value) return
    cancel()
    drag = {
      pointer: e.pointerId,
      offset: small.value ? e.clientY : e.clientX,
      v: amount.value,
      extent: small.value ? host.value.clientHeight : host.value.clientWidth,
    }
    resizing.value = true
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function resize(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointer) return
    const d = drag.offset - (small.value ? e.clientY : e.clientX)
    amount.value = Math.max(0, Math.min(maximum.value, drag.v + d / drag.extent))
  }
  function end(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointer) return
    if (e.type === 'pointercancel') amount.value = drag.v
    resizing.value = false
    drag = undefined
    if (amount.value < 0.075) expand('desk')
  }
  function adjust(d: number) {
    cancel()
    const n = Math.max(0, Math.min(maximum.value, amount.value + d))
    if (n === 0) expand('desk')
    else amount.value = n
  }
  onBeforeUnmount(() => {
    cancel()
    window.removeEventListener('resize', sync)
  })
  return {
    host,
    tool,
    amount,
    theme,
    resizing,
    small,
    expand,
    back,
    begin,
    resize,
    end,
    adjust,
    startPull,
    movePull,
    finishPull,
    suppress,
  }
}
