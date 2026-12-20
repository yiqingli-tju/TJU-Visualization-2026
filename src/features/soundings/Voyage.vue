<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch, ref, shallowRef, toRef } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { getEvidence, visible } from '../../shared/data'
import { useInvestigation } from '../../shared/store'
import {
  materials,
  materialTitle,
  stamp,
  clock,
  dayTrip,
  type Material,
  type Passage,
  type PersonLog,
  type Moment,
  type Waypoint,
} from './model'
import {
  isCompact,
  mapScene,
  chartCameras,
  chartPositions,
  timeGeometry,
  margin,
  headerY,
  clamp,
  lerp,
  type Camera,
  type Screen,
  type XY,
} from './geometry'
import { useMotion } from './motion'
import Ground from './Ground.vue'
import DailyField from './DailyField.vue'

const props = defineProps<{
  log: PersonLog
  trip: Passage
  index: number
  night: boolean
  constrained: boolean
  compare?: Material
}>()
const emit = defineEmits<{
  select: [trip: Passage, moment: Moment, exact?: Waypoint]
  layer: [amount: number]
  preview: [p?: { trip: Passage; moment: Moment }]
  inspect: [source: Material | undefined]
  evidence: [id: string]
  browse: []
  step: [d: number]
}>()
const store = useInvestigation()
const box = ref<HTMLDivElement>()
const screen = shallowRef<Screen>({ w: 1100, h: 680 })
const size = () => {
  const el = box.value
  if (el?.clientWidth && el.clientHeight) screen.value = { w: el.clientWidth, h: el.clientHeight }
}
let observer: ResizeObserver
onMounted(() => {
  size()
  observer = new ResizeObserver(size)
  observer.observe(box.value!)
})
onUnmounted(() => observer?.disconnect())
const {
  amount,
  cursorX,
  nudge,
  expanded,
  moving,
  active,
  weights,
  inspecting: held,
  start,
  move,
  end,
  press,
  release,
  spread,
  keys,
  stopClick,
  clear,
} = useMotion(toRef(props, 'trip'), toRef(props, 'index'), screen, box, choose)
watch(amount, (v) => emit('layer', v))
watch(held, (v) => emit('inspect', v))
const inspecting = computed(() => held.value ?? props.compare)
const compact = computed(() => isCompact(screen.value.w))
const tight = computed(() => screen.value.w < 480)
const pos = computed(() => chartPositions(props.trip))
const cameras = computed(() => chartCameras(screen.value, pos.value))
// Move the map camera, never an artificial passenger. The same transform is used
// for coastline, road nodes and the actual location of every pin.
const flight = shallowRef<{ start: Camera; progress: number }>()
const scene = computed(() =>
  mapScene(cameras.value, pos.value, active.value, weights.value, amount.value, flight.value),
)
let lastCamera: Camera | undefined
let flyFrame = 0
watch(
  scene,
  (v) => {
    lastCamera = v.camera
  },
  { flush: 'post', immediate: true },
)
watch(
  () => props.trip.id,
  () => {
    cancelAnimationFrame(flyFrame)
    const start = lastCamera
    if (!start || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t0 = performance.now()
    flight.value = { start, progress: 0 }
    function tick(now: number) {
      if (!start) return
      const t = clamp((now - t0) / 280, 0, 1)
      flight.value = t === 1 ? undefined : { start, progress: 1 - (1 - t) ** 3 }
      if (t < 1) flyFrame = requestAnimationFrame(tick)
    }
    flyFrame = requestAnimationFrame(tick)
  },
)
onUnmounted(() => cancelAnimationFrame(flyFrame))
const labelWidths = shallowRef<Record<string, number>>({})
const labelObservers = new Map<HTMLElement, ResizeObserver>()
// Use the rendered width to end each leader next to its label.
const vMeasure = {
  mounted(el: HTMLElement) {
    const update = () => {
      const id = el.dataset.visit!
      const width = el.offsetWidth
      if (width && labelWidths.value[id] !== width) labelWidths.value = { ...labelWidths.value, [id]: width }
    }
    const watchSize = new ResizeObserver(update)
    labelObservers.set(el, watchSize)
    watchSize.observe(el)
    update()
  },
  unmounted(el: HTMLElement) {
    labelObservers.get(el)?.disconnect()
    labelObservers.delete(el)
  },
}
const line = computed(() => timeGeometry(screen.value, props.trip, amount.value))
const moment = computed(() => props.trip.moments[active.value])
const ml = computed(() => margin(screen.value.w))
const handle = computed(() => headerY(screen.value.h, amount.value))
const stepOfTrip = computed(() => props.log.trips.indexOf(props.trip))
const fromOtherDay = (time: string) => time.slice(0, 10) !== props.trip.start.slice(0, 10)
const detail = computed(() =>
  inspecting.value
    ? moment.value.points.filter((v) => visible(v, inspecting.value!)).length
    : moment.value.points.length,
)
const allowSpread = computed(
  () => clamp((amount.value - 0.29) / 0.48, 0, 1) * clamp((screen.value.w - 651) / 64, 0, 1),
)
const mats = computed(() =>
  materials.map((s) => {
    const rows = props.log.points.filter((v) => visible(v, s))
    return {
      name: materialTitle[s],
      s,
      count: props.trip.points.filter((v) => visible(v, s)).length,
      included: !!getEvidence('member', props.trip.person, s),
      total: rows.length,
      days: new Set(rows.map((v) => v.time.slice(0, 10))).size,
    }
  }),
)
function choose(index: number) {
  clear()
  emit('select', props.trip, props.trip.moments[index])
}
function peekDay(i?: number) {
  emit('preview', i === undefined ? undefined : dayTrip(props.log, i, props.trip.id))
}
function chooseDay(i: number) {
  const hit = dayTrip(props.log, i, props.trip.id)
  if (hit) emit('select', hit.trip, hit.moment)
}
function chooseSite(p: Waypoint) {
  const m = props.trip.moments.find((t) => t.time === p.time)!
  emit('select', props.trip, m, p)
  emit('evidence', p.visit_id)
}
function point(e: Waypoint, group: number) {
  if (group !== active.value) choose(group)
  else chooseSite(e)
}
const pins = computed(() =>
  scene.value.pins.map((p) => {
    const t = line.value
    const x = t.stamps[p.group].x + p.lane * t.gap
    const y = t.y(inspecting.value ? materials.indexOf(inspecting.value) : 0, x)
    const lean = clamp((y - p.y) * 0.39, 12, 143)
    const shade = inspecting.value ? p.point.presence[inspecting.value] : 'edge'
    const link =
      'M' +
      p.x +
      ',' +
      p.y +
      ' C' +
      lerp(p.x, x, 0.08) +
      ',' +
      (p.y + lean) +
      ' ' +
      x +
      ',' +
      (y - lean * 0.63) +
      ' ' +
      x +
      ',' +
      y
    return { ...p, tx: x, ty: y, link, shade }
  }),
)
// Only use short, recorded geographic labels that fit outside the lens and calendar.
const mapNames = computed(() => {
  const { w, h } = screen.value
  if (w < 715 || amount.value > 0.25 || inspecting.value) return []
  const { anchor, r } = scene.value
  const names = new Set<string>()
  const labels: { x: number; y: number; text: string; from: XY; endX: number }[] = []
  for (const pin of pins.value) {
    if (
      pin.group === active.value ||
      pin.weight > 0.06 ||
      Math.hypot(pin.x - anchor.x, pin.y - anchor.y) < r + 10
    )
      continue
    const p = getEvidence('place', pin.point.place_id)!
    const text = p.name_source !== 'generated' && p.name.length < 14 ? p.name : p.nearest_city
    if (!text || names.has(text)) continue
    const width = text.length * 7.2
    for (const [dx, dy] of [
      [12, -19],
      [12, 23],
      [-width - 10, -18],
      [-width - 10, 22],
    ]) {
      const x = pin.x + dx,
        y = pin.y + dy
      if (x < w * 0.31 || x + width > w - ml.value || y < 24 || y > h * 0.538) continue
      if (x + width > w - ml.value - clamp(w * 0.29, 224, 392) - 16 && y < h * 0.044 + 164) continue
      if (Math.hypot(clamp(anchor.x, x, x + width) - anchor.x, y - anchor.y) < r + 16) continue
      if (labels.some((z) => Math.abs(z.y - y) < 22 && Math.abs(z.x - x) < 114)) continue
      if (pins.value.some((v) => v.x > x - 10 && v.x < x + width + 10 && Math.abs(v.y - y) < 18)) continue
      labels.push({ x, y, text, from: pin, endX: dx > 0 ? x - 3 : x + width + 3 })
      names.add(text)
      break
    }
    if (labels.length === 3) break
  }
  return labels
})
const siteLabels = computed(() => {
  const { w, h } = screen.value,
    a = amount.value
  const selected = pins.value.filter((p) => p.group === active.value).sort((m, n) => m.y - n.y)
  const spacing = h < 402 ? 16 : compact.value ? 21 : clamp(h * 0.044, 21, 32)
  const cy = clamp(
    h * 0.416,
    Math.min(h * 0.414, 186),
    h * 0.56 - (h < 400 ? 11 : 19) - ((selected.length - 1) * spacing) / 2,
  )
  const toRight = w - ml.value
  return selected.map((p, i) => {
    const name = p.point.site
    const y = cy + (i - (selected.length - 1) * 0.5) * spacing
    const ry = (tight.value ? 0.145 : 0.137) * h + (i - (selected.length - 1) * 0.5) * spacing
    const count = props.log.sites.get(p.point.place_id)!.length
    const wide = w >= 760 && h > 440
    const labelWidth = wide ? Math.min(320, w * 0.262) : w * (tight.value ? 0.409 : 0.302)
    const textWidth = labelWidths.value[p.point.visit_id] ?? labelWidth
    const t = a * a * (3 - 2 * a)
    const tx = lerp(ml.value, toRight - textWidth, t)
    const ty = lerp(y, ry, t) + Math.sin(a * Math.PI) * h * 0.092
    const rightSide = tx + textWidth / 2 < p.x
    const startX = rightSide ? tx + textWidth + 8 : tx - 8
    const d =
      'M' +
      startX +
      ' ' +
      ty +
      ' C' +
      lerp(startX, p.x, 0.36) +
      ' ' +
      ty +
      ' ' +
      lerp(startX, p.x, 0.8) +
      ' ' +
      p.y +
      ' ' +
      p.x +
      ' ' +
      p.y
    const clearance = Math.max(tx - p.x, p.x - (tx + textWidth))
    return {
      p,
      count,
      name,
      labelWidth,
      wide,
      tx,
      d,
      alpha: p.shade === 'absent' ? 0.16 : 1,
      leader: clamp(clearance / 25, 0, 1),
      offset: ty,
    }
  })
})
const scale = computed(() => {
  const s = scene.value
  if (s.phase < 0.99 || s.r < 53) return
  const len = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20].filter((n) => n * s.lens.k < s.r * 0.68).at(-1)
  if (!len) return
  const offsets: XY[] = [
    { x: 0, y: 0.73 },
    { x: 0.35, y: -0.6 },
    { x: 0.49, y: 0.05 },
    { x: -0.32, y: 0.56 },
    { x: 0, y: -0.63 },
  ]
  const options = offsets.map((p) => ({ x: s.anchor.x + p.x * s.r, y: s.anchor.y + p.y * s.r }))
  const target = options.find((p) =>
    scene.value.pins.every(
      (q) => Math.abs(q.x - p.x) > len * s.lens.k * 0.55 + 11 || Math.abs(q.y - p.y) > 23,
    ),
  )
  if (!target) return
  return {
    ...target,
    length: len * s.lens.k,
    label: len < 1 ? '≈ ' + Math.round(len * 1000) + ' m' : '≈ ' + len + ' km',
  }
})
const sourceNote = computed(() => {
  const source =
    inspecting.value ??
    (['FILAH', 'TROUT'] as const).find((s) => pins.value.some((p) => p.point.presence[s] === 'node'))
  if (!source) return
  const nodes = pins.value.filter((p) => p.point.presence[source] === 'node')
  if (!nodes.length || compact.value || (!inspecting.value && amount.value < 0.91)) return
  const p = nodes.find((n) => n.group === active.value) ?? nodes[0]
  const text = nodes.length > 1 ? '仅有地点 ' + nodes.length + ' 处' : p.point.site + ' · 仅有地点'
  const left = p.tx > screen.value.w * 0.74
  const x = p.tx + (left ? -13 : 13),
    y = line.value.y(materials.indexOf(source), p.tx) - 32
  return {
    x,
    y,
    tx: p.tx,
    ty: line.value.y(materials.indexOf(source), p.tx) - 9,
    anchor: left ? 'end' : 'start',
    text: text.length > 30 ? '仅有地点' : text,
  }
})
const overnightNote = computed(() => {
  const first = props.trip.moments.find((m) => fromOtherDay(m.time))
  return first ? clock(first.time) + ' 起为次日' : ''
})
const times = computed(() =>
  line.value.labels.map((g) => ({ ...g, label: clock(g.time), nextDay: fromOtherDay(g.time) })),
)
const sourceX = computed(() => line.value.left - (compact.value ? 10 : 14))
const legendWidth = computed(() => Math.max(0, sourceX.value - ml.value))
const micro = computed(() => legendWidth.value >= 310)
const compactFade = computed(() => clamp(1 - amount.value * 2.6, 0, 1))
const sourceCount = computed(() => mats.value.map((r) => r.name + ' ' + r.count + ' 条').join('、'))
const unit = computed(() =>
  props.trip.moments.length === 1 ? '单一时刻' : line.value.ordinal ? '按时刻先后排列' : '按时间间隔排列',
)
function styleAt(x: number, y: number) {
  return { left: x + 'px', top: y + 'px' }
}
function over(point: Waypoint) {
  store.hover({ kind: 'visit', id: point.visit_id })
}
function out() {
  store.hover(null)
}
onUnmounted(() => {
  out()
  emit('layer', 0)
  emit('inspect', undefined)
})
</script>

<template>
  <div class="voyage" :class="{ compact, tight, 'is-open': expanded, 'is-moving': moving }">
    <div
      class="water-stage"
      :data-depth="amount.toFixed(3)"
      ref="box"
      @pointerdown="start($event)"
      @pointermove="move($event, line)"
      @pointerleave="!moving && end($event)"
      @pointerup="end"
      @pointercancel="end"
      @lostpointercapture="end"
      @keydown="keys"
      @click.capture="stopClick"
    >
      <Ground :scene="scene" :screen="screen" :amount="amount" :night="night" />
      <svg class="traces-ink" aria-hidden="true">
        <text
          v-if="scene.target && scene.phase > 0.97 && !tight"
          class="inset-note"
          :x="scene.anchor.x"
          :y="scene.anchor.y - scene.r - 4"
          text-anchor="middle"
        >
          局部放大
        </text>
        <g v-if="scale" class="km" :transform="'translate(' + scale.x + ',' + scale.y + ')'">
          <rect :x="-scale.length / 2 - 4" y="-13" :width="scale.length + 8" height="22" />
          <text text-anchor="middle" y="0">{{ scale.label }}</text>
          <path :d="'M' + -scale.length / 2 + ' 3v3h' + scale.length + 'v-3'" />
        </g>
        <g v-for="l in siteLabels" :key="l.p.point.visit_id" class="site-leads">
          <path :d="l.d" :opacity="l.alpha * l.leader" />
        </g>
        <g v-for="p in pins" :key="p.point.visit_id" :data-pin="p.point.visit_id">
          <path
            v-if="p.shade === 'edge'"
            :d="p.link"
            fill="none"
            :stroke="p.weight > 0.4 ? 'var(--book-action)' : 'var(--desk-faint)'"
            :opacity="0.22 + p.weight * 0.62"
            :stroke-width="0.74 + 0.52 * p.weight"
          />
          <g
            v-if="p.shade !== 'absent'"
            class="pin"
            :class="{ active: p.group === active, outlined: p.shade === 'node' }"
            :transform="'translate(' + p.x + ',' + p.y + ')'"
            @click="point(p.point, p.group)"
            @pointerenter="over(p.point)"
            @pointerleave="out"
          >
            <circle :r="p.group === active ? 12 : 9" fill="transparent" />
            <circle v-if="p.weight > 0.01" :r="7 + p.weight * 2" class="pin-focus" :opacity="p.weight" />
            <circle class="pin-dot" :r="p.shade === 'node' ? 6 : 2.65 + p.weight * 1.75" />
            <title>{{ p.point.site }} · {{ p.point.time.slice(0, 16) }}</title>
          </g>
        </g>
        <g v-for="l in mapNames" :key="l.text" class="chart-locator" :style="{ opacity: compactFade }">
          <path :d="'M' + l.from.x + ' ' + l.from.y + ' L' + l.endX + ' ' + l.y" />
          <text :x="l.x" :y="l.y + 4">{{ l.text }}</text>
        </g>
        <g v-for="(s, j) in mats" :key="s.s" :opacity="inspecting && inspecting !== s.s ? 0.21 : 1">
          <path :d="line.path(j) + ' H' + screen.w" class="guide-arc" :opacity="s.count ? 0.47 : 0.24" />
        </g>
        <g
          v-for="p in pins"
          :key="'time' + p.point.visit_id"
          :transform="'translate(' + p.tx + ' 0)'"
          :class="[
            'visit-column',
            {
              active: active === p.group,
              brushed: store.state.timeBrush && store.marked('visit', p.point.visit_id) === 'direct',
            },
          ]"
          @click="choose(p.group)"
          @pointerenter="over(p.point)"
          @pointerleave="out"
        >
          <path
            :d="'M0 ' + line.y(0, p.tx) + 'V' + line.y(2, p.tx)"
            :opacity="amount * 0.2 + p.weight * 0.36"
            class="plumb"
          />
          <g
            v-for="(s, j) in mats"
            :key="s.s"
            :class="['source-dot', p.point.presence[s.s]]"
            :data-relation="p.point.presence[s.s]"
            :transform="'translate(0,' + line.y(j, p.tx) + ')'"
            :opacity="inspecting && inspecting !== s.s ? 0.25 : 1"
          >
            <circle fill="transparent" :r="Math.min(11, line.gap * 0.6)" />
            <circle v-if="inspecting === s.s && p.point.presence[s.s] === 'edge'" r="9" class="echo" />
            <path
              v-if="p.point.presence[s.s] === 'absent'"
              :d="compact ? 'M-2.7 -2.7L2.7 2.7M-2.7 2.7L2.7 -2.7' : 'M-3.2 -3.2L3.2 3.2M-3.2 3.2L3.2 -3.2'"
            />
            <circle
              v-else
              class="sample"
              :r="
                Math.min(
                  line.gap * 0.45,
                  3.3 + amount * 1.65 + p.weight * 0.8 + (p.point.presence[s.s] === 'node' ? 0.6 : 0),
                )
              "
            />
            <title>
              {{ s.name }} · {{ p.point.site }} ·
              {{
                p.point.presence[s.s] === 'edge'
                  ? '收录到访'
                  : p.point.presence[s.s] === 'node'
                    ? '仅有地点'
                    : '无此地点'
              }}
            </title>
          </g>
        </g>
        <g v-if="sourceNote" class="source-note" pointer-events="none">
          <text :x="sourceNote.x" :y="sourceNote.y" :text-anchor="sourceNote.anchor">
            {{ sourceNote.text }}
          </text>
          <path
            :d="'M' + sourceNote.x + ' ' + (sourceNote.y + 4) + ' L' + sourceNote.tx + ' ' + sourceNote.ty"
          />
        </g>
        <path
          v-if="line.stagger"
          :d="
            line.labels
              .map((g) => 'M' + g.x + ' ' + (line.base(g.x) + 7) + 'L' + g.xShown + ' ' + (g.yShown - 10))
              .join(' ')
          "
          class="label-ticks"
        />
        <g
          v-for="g in line.stamps"
          :key="g.time"
          class="group-bracket"
          :class="{ active: active === g.group }"
        >
          <path
            v-if="g.half"
            :d="'M' + (g.x - g.half) + ' ' + (line.y(2, g.x) + 10) + 'v4h' + g.half * 2 + 'v-4'"
          />
          <path :d="'M' + g.x + ' ' + (line.base(g.x) - 4) + 'v10'" />
          <path
            v-if="active === g.group"
            class="needle"
            :d="'M' + (g.x - 4) + ' ' + (line.base(g.x) + 3) + 'h8l-4 8Z'"
          />
        </g>
        <g v-if="cursorX !== undefined" class="live-needle" pointer-events="none">
          <path
            :d="'M' + cursorX + ' ' + (line.y(0, cursorX) - 13) + 'V' + (line.base(cursorX) + 7)"
            stroke="var(--book-action)"
            stroke-width="1.5"
          />
          <circle :cx="cursorX" :cy="line.base(cursorX)" r="4" fill="var(--book-action)" />
        </g>
        <g class="minute-ticks">
          <path
            v-for="tick in line.ticks"
            :key="tick.x"
            :d="'M' + tick.x + ' ' + line.base(tick.x) + 'v' + tick.y"
          />
        </g>
      </svg>
      <div class="voyage-identity">
        <slot name="identity" />
        <div class="trip-stepper skip-drag">
          <button aria-label="上一趟行程" :disabled="stepOfTrip < 1" @click="emit('step', -1)">
            <ChevronLeft />
          </button>
          <button class="trip-title" aria-label="按日期、地点或行程编号查找" @click="emit('browse')">
            {{ trip.start.slice(0, 10).replaceAll('-', '.') }}<small>№ {{ trip.id.slice(5) }}</small>
          </button>
          <button
            aria-label="下一趟行程"
            :disabled="stepOfTrip === log.trips.length - 1"
            @click="emit('step', 1)"
          >
            <ChevronRight />
          </button>
        </div>
        <div class="clock-face" :class="{ rolled: fromOtherDay(moment.time) }">
          <Transition name="time-roll"
            ><span :key="moment.time">{{ clock(moment.time) }}</span></Transition
          >
          <b v-if="fromOtherDay(moment.time)">次日</b>
        </div>
        <div class="clock-note" :style="{ opacity: tight ? compactFade : 1 }">
          <span>{{
            inspecting
              ? inspecting + ' 收录 ' + detail + ' 条'
              : moment.points.length > 1
                ? '同刻 ' + moment.points.length + ' 条'
                : '1 条到访'
          }}</span>
          <span v-if="screen.w >= 825 && !expanded">{{ constrained ? '范围内次数' : '各地全期次数' }}</span>
        </div>
      </div>
      <template v-for="label in siteLabels" :key="label.p.point.visit_id">
        <button
          v-measure
          class="visit-site"
          :data-visit="label.p.point.visit_id"
          :class="{ travelling: amount > 0.1 && amount < 0.9 }"
          :data-stop-name="label.p.point.site"
          :style="{
            maxWidth: label.labelWidth + 'px',
            top: label.offset + 'px',
            left: label.tx + 'px',
            height: (compact ? 22 : clamp(screen.h * 0.047, 24, 33)) + 'px',
            opacity: label.alpha,
          }"
          :title="label.name + ' · ' + label.p.point.visit_id"
          @pointerenter="over(label.p.point)"
          @pointerleave="out"
          @click="chooseSite(label.p.point)"
        >
          <span>{{ label.name }}</span
          ><small v-if="label.wide">{{ label.count }} 次</small>
        </button>
      </template>
      <div v-if="screen.w > 540 && amount < 0.51" class="archive-panel" :style="{ opacity: compactFade }">
        <DailyField
          :log="log"
          :trip="trip"
          :moment="moment"
          :constrained="constrained"
          @choose="chooseDay"
          @preview="peekDay"
        />
      </div>
      <button
        class="lift-sources"
        :style="{ top: handle + 'px' }"
        :aria-expanded="expanded"
        :aria-label="expanded ? '合回海图' : '展开三份来源'"
        @pointerdown.stop="start($event, true)"
        @click="spread(!expanded)"
        title="上下拖动，松手停住。上下方向键微调"
        @keydown.up.stop.prevent="nudge(0.1)"
        @keydown.down.stop.prevent="nudge(-0.1)"
      >
        <svg viewBox="0 0 34 34" fill="none" aria-hidden="true">
          <path d="M2 17L16 10L32 17L17 24Z" :transform="'translate(0 ' + (-6 * amount - 2) + ')'" />
          <path d="M2 17L17 24L32 17" :transform="'translate(0 ' + (3 - 3 * amount) + ')'" opacity=".75" />
          <path d="M2 17L17 24L32 17" :transform="'translate(0 ' + (8 - amount) + ')'" opacity=".45" /></svg
        >{{
          amount > 0.96 ? '合回海图' : amount > 0.035 ? '分层 ' + Math.round(amount * 100) + '%' : '上提来源'
        }}
      </button>
      <div
        v-if="allowSpread > 0"
        class="stream-heading"
        :style="{ top: handle + 'px', opacity: allowSpread, width: legendWidth + 'px' }"
      >
        <span>{{ constrained ? '范围内' : '全期' }}</span
        ><span>{{ micro ? '按日 · 高亮本趟' : '记录天数' }}</span
        ><span>本趟</span>
      </div>
      <div
        v-if="amount > 0.84 && !compact && screen.w > 840"
        class="unit-note"
        :style="styleAt(line.left + 8, handle)"
      >
        {{ unit }}　·　按住来源单独查看
      </div>
      <button
        v-for="(s, j) in mats"
        :key="s.s"
        :class="['source-stream', { dim: inspecting && inspecting !== s.s, lit: inspecting === s.s }]"
        :data-stream="s.s"
        :style="{
          top: line.row(j) + 'px',
          width: legendWidth + 'px',
          height: (amount > 0.5 ? 48 : 32) + 'px',
        }"
        :aria-label="
          s.name + '，本趟收录 ' + s.count + ' 条，' + (constrained ? '范围内' : '全期') + s.total + ' 条'
        "
        :aria-pressed="inspecting === s.s"
        @click="!$event.detail && !expanded && spread(true)"
        @pointerdown="press(s.s, $event)"
        @pointerup="release(s.s)"
        @pointercancel="clear"
        @blur="clear"
        @keydown.space.prevent="!expanded ? spread(true) : !$event.repeat && press(s.s)"
        @keydown.enter.prevent="!expanded ? spread(true) : !$event.repeat && press(s.s)"
        @keyup.space="release(s.s)"
        @keyup.enter="release(s.s)"
      >
        <span class="material-label"
          >{{ s.name
          }}<small v-if="compact && expanded && allowSpread === 0"
            >{{ constrained ? '范围内' : '全期' }} {{ s.total }}</small
          ></span
        >
        <template v-if="allowSpread > 0">
          <b class="stream-count" :style="{ opacity: allowSpread }">{{ s.total }}</b>
          <div class="stream-days" :style="{ opacity: allowSpread }">
            <template v-if="!s.included">无此委员</template>
            <DailyField v-else-if="micro && s.total" :log="log" :trip="trip" :moment="moment" :source="s.s" />
            <template v-else>{{ s.days }} 天</template>
          </div>
        </template>
        <b class="trip-count">{{ s.count }}</b>
      </button>
      <button
        v-for="s in times"
        :key="s.time"
        class="moment"
        :class="{ staggered: line.stagger }"
        :data-instant="s.time"
        :aria-pressed="active === s.group"
        :style="styleAt(s.xShown, s.yShown)"
        @click="choose(s.group)"
        :aria-label="s.time.slice(0, 16) + '，' + trip.moments[s.group].points.length + ' 条到访'"
      >
        <span>{{ s.label }}</span
        ><small v-if="s.nextDay && !line.stagger">次日</small>
      </button>
      <div
        class="unit-summary"
        v-if="!expanded || compact || (overnightNote && line.stagger)"
        :style="{ top: screen.h * 0.91 + 'px' }"
      >
        {{ unit }}<span v-if="overnightNote && line.stagger">{{ overnightNote }}</span>
      </div>
      <output class="sr-desk" aria-live="polite"
        >{{ trip.person }} {{ trip.id }} {{ moment.time }}
        {{ moment.points.map((v) => v.site).join('、') }}。本趟 {{ sourceCount }}。{{
          inspecting ? inspecting + ' 此刻收录 ' + detail + ' 条' : ''
        }}</output
      >
    </div>
  </div>
</template>
