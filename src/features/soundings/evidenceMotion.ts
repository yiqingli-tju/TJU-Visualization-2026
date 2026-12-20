import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { restorationPath, type materialGaps } from './model'
import { useInvestigation } from '../../shared/store'

type Sample = ReturnType<typeof materialGaps>[number]
export function useEvidenceMotion(source: Ref<Sample>, key: Ref<string>) {
  const store = useInvestigation()
  const path = computed(() => restorationPath(source.value, store.options))
  const length = computed(() => path.value.rows.length)
  const progress = ref<Map<string, number>>(new Map())
  const playing = ref(false)
  const scrubbing = ref(false)
  const count = computed(() => Math.min(length.value, progress.value.get(key.value) ?? 0))
  const step = computed(() => path.value.steps[count.value])
  const added = computed(() => new Set(path.value.rows.slice(0, count.value).map((r) => r.stance_id)))
  const ratio = computed(() => count.value / Math.max(1, length.value))
  const data = computed(() => {
    const steps = path.value.steps
    const values = steps.flatMap((s) => (s.gap === null ? [] : [s.gap]))
    const low = Math.min(0, ...values),
      high = Math.max(0, ...values)
    const y = (v: number) => 2 + (18 * (high - v)) / (high - low || 1)
    const marks = steps.map((s, i) => ({
      x: (i / Math.max(1, steps.length - 1)) * 100,
      y: s.gap === null ? null : y(s.gap),
      included: i > 0 && s.scored !== steps[i - 1].scored,
    }))
    const crossings = steps.flatMap((step, i) => {
      const prev = steps[i - 1]?.gap
      return step.gap !== null &&
        prev != null &&
        Math.abs(step.gap) > 1e-9 &&
        Math.abs(prev) > 1e-9 &&
        step.gap * prev < 0
        ? [i]
        : []
    })
    return {
      zero: y(0),
      marks,
      crossings,
      curve: marks
        .map((m, i) => (m.y === null ? '' : (i && marks[i - 1].y !== null ? 'L' : 'M') + m.x + ' ' + m.y))
        .join(' '),
    }
  })
  let frame = 0
  function stop() {
    cancelAnimationFrame(frame)
    playing.value = false
  }
  function seek(value: number) {
    stop()
    progress.value.set(key.value, Math.min(length.value, Math.max(0, Math.round(value))))
  }
  function toggle() {
    if (playing.value) {
      stop()
      return
    }
    const from = count.value,
      to = from === length.value ? 0 : length.value
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seek(to)
      return
    }
    const start = performance.now()
    const duration = Math.min(3500, Math.max(340, Math.abs(from - to) * 63))
    playing.value = true
    function tick(now: number) {
      const fraction = Math.min(1, Math.max(0, (now - start) / duration))
      progress.value.set(key.value, Math.round(from + (to - from) * fraction))
      if (fraction === 1) stop()
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  watch(
    key,
    () => {
      stop()
      scrubbing.value = false
    },
    { flush: 'sync' },
  )
  function clear() {
    stop()
    progress.value.clear()
    scrubbing.value = false
  }
  store.$onAction(({ name, after }) => {
    if (['reset', 'restore', 'rewind'].includes(name)) after(clear)
  })
  onBeforeUnmount(stop)
  return { path, length, playing, scrubbing, count, step, added, ratio, data, stop, seek, toggle }
}
