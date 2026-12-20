<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowUpRight, Undo2 } from '@lucide/vue'
import { baseRoster, useInvestigation } from '../../shared/store'
import {
  materialTitle,
  stamp,
  dayTrip,
  type Material,
  type PersonLog,
  type Moment,
  type Passage,
} from './model'
import { visible } from '../../shared/data'
import { shortName, signed } from '../../shared/labels'
import { combinationsReport, rosterId } from '../people/rosters'
import { calendar } from '../activities/model'
const props = defineProps<{
  person: string
  people: { name: string; log?: PersonLog; statements: number }[]
  day?: string
  inspect?: Material
  pinned: string
}>()
const emit = defineEmits<{
  hover: [n?: string]
  preview: [p?: { trip: Passage; moment: Moment }]
  swap: [s?: { gap: number | null; label: string }]
  person: [n: string]
  jump: [id: string]
  select: [p: Passage, m: Moment]
}>()
const store = useInvestigation()
const hovered = ref<number>()
const report = computed(() => combinationsReport(store.query, store.options))
const exit = ref('Teddy Goldstein')
const choices = computed(() =>
  report.value.single
    .filter((t) => t.drop[0] === exit.value)
    .sort((a, b) => a.add[0].localeCompare(b.add[0])),
)
const active = computed(() =>
  store.state.roster ? report.value.byId.get(rosterId(store.state.roster)) : undefined,
)
const max = computed(() =>
  Math.max(1, ...report.value.single.map((x) => Math.abs(x.gap ?? 0)), Math.abs(report.value.base.gap ?? 0)),
)
const x = (n: number) => 50 + (46 * n) / max.value
const traces = computed(() =>
  props.people.map((p) => {
    const counts =
      p.log?.days.map((d) => d.visits.filter((v) => !props.inspect || visible(v, props.inspect)).length) ?? []
    return {
      ...p,
      counts,
      total: counts.reduce((a, b) => a + b, 0),
      path: counts.map((count, i) => (count ? 'M' + (i + 0.5) + ' 14v-' + count : '')).join(' '),
    }
  }),
)
const index = computed(() => hovered.value ?? calendar.indexOf(props.day ?? ''))
const field = ref<HTMLElement>()
const candidate = ref<HTMLElement>()
const marker = ref<number>()
const pending = ref<string>()
const changeName = ref<string>()
let drag: number | undefined,
  swapDrag: number | undefined,
  activeRow: (typeof traces.value)[number] | undefined
let pendingVisit: ReturnType<typeof dayTrip>
let releaseAt = -Infinity
function leave() {
  if (drag !== undefined) return
  emit('hover', undefined)
  emit('preview')
  marker.value = hovered.value = undefined
  activeRow = undefined
  pendingVisit = undefined
}
function sweep(e: PointerEvent) {
  if (!field.value || (drag === undefined && e.pointerType !== 'mouse')) return
  const items = Array.from(field.value.querySelectorAll<HTMLElement>('[data-crew]'))
  const i = items.findIndex((el) => {
    const r = el.getBoundingClientRect()
    return e.clientY >= r.top && e.clientY < r.bottom
  })
  const row = traces.value[i]
  if (!row) {
    if (drag === undefined) leave()
    return
  }
  const body = items[i].querySelector('svg')!.getBoundingClientRect()
  const f = (e.clientX - body.left) / body.width
  activeRow = row
  emit('hover', row.name)
  if (f >= 0 && f <= 1) {
    marker.value = f * 100
    hovered.value = Math.min(calendar.length - 1, Math.floor(f * calendar.length))
    pendingVisit = row.log && dayTrip(row.log, hovered.value)
  } else {
    marker.value = hovered.value = undefined
    pendingVisit = undefined
  }
  // A blank day leaves the latest observed position in place. The reading shows 0.
  if (pendingVisit || hovered.value === undefined || drag === undefined) emit('preview', pendingVisit)
}
function begin(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0 || !(e.target as Element).closest('[data-crew]')) return
  drag = e.pointerId
  field.value?.setPointerCapture(e.pointerId)
  sweep(e)
}
function finish(e: PointerEvent) {
  if (drag !== e.pointerId) return
  drag = undefined
  releaseAt = performance.now()
  if (e.type === 'pointerup' && activeRow) {
    if (pendingVisit) emit('select', pendingVisit.trip, pendingVisit.moment)
    else emit('person', activeRow.name)
  }
  leave()
}
function showCandidate(e: PointerEvent) {
  if (swapDrag !== e.pointerId && !(!swapDrag && e.pointerType === 'mouse')) return
  const rows = candidate.value?.querySelectorAll<HTMLElement>('[data-replace]')
  if (!rows?.length) return
  const i = Array.from(rows).findIndex((el) => {
    const r = el.getBoundingClientRect()
    return e.clientY >= r.top && e.clientY < r.bottom
  })
  const hit = choices.value[i]
  if (!hit) {
    endCandidate()
    return
  }
  pending.value = hit.id
  emit('swap', { gap: hit.gap, label: shortName(exit.value) + ' → ' + shortName(hit.add[0]) })
  const rect = candidate.value!.getBoundingClientRect()
  changeName.value = e.clientY - rect.top + 'px'
}
function grab(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0 || !(e.target as Element).closest('[data-replace]')) return
  swapDrag = e.pointerId
  candidate.value?.setPointerCapture(e.pointerId)
  showCandidate(e)
}
function endCandidate() {
  pending.value = changeName.value = undefined
  emit('swap')
}
function drop(e: PointerEvent) {
  if (swapDrag !== e.pointerId) return
  swapDrag = undefined
  const pick = choices.value.find((r) => r.id === pending.value)
  if (e.type === 'pointerup' && pick) store.setRoster(pick.id === active.value?.id ? null : pick.names)
  endCandidate()
}
function choose(n: string, e: MouseEvent) {
  if (!e.detail || performance.now() - releaseAt > 320) emit('person', n)
}
</script>
<template>
  <div class="lower-field">
    <section
      class="crew"
      ref="field"
      @pointerdown="begin"
      @pointermove="sweep"
      @pointerup="finish"
      @pointercancel="finish"
      @lostpointercapture="finish"
      aria-label="六位委员的到访，移入预览，单击固定"
      @pointerleave="leave"
    >
      <div class="crew-heading">
        <button data-pull="people-room" title="横拖展开画像" @click="emit('jump', 'people-room')">
          委员画像 <ArrowUpRight />
        </button>
        <span>{{ stamp(calendar[0]) }}</span
        ><b>{{ hovered === undefined ? '横拖查日期' : stamp(calendar[hovered]) }}</b>
        <span>{{ stamp(calendar.at(-1)!) }}</span>
        <small>{{ materialTitle[inspect ?? 'journalist'] }}</small>
      </div>
      <button
        v-for="p in traces"
        :key="p.name"
        class="member-trace"
        :data-crew="p.name"
        :aria-label="'聚焦 ' + p.name"
        :aria-pressed="p.name === pinned"
        :class="{ live: p.name === person }"
        @click="choose(p.name, $event)"
      >
        <span>{{ shortName(p.name) }}</span>
        <svg :viewBox="'0 0 ' + calendar.length + ' 15'" preserveAspectRatio="none" aria-hidden="true">
          <path :d="p.path" />
          <path
            v-if="index >= 0"
            :d="'M' + (marker !== undefined ? (marker * calendar.length) / 100 : index + 0.5) + ' 0V15'"
            class="plumb-day"
          />
        </svg>
        <span>{{ hovered === undefined ? p.total : (p.counts[hovered] ?? 0) }}</span>
      </button>
    </section>
    <section
      ref="candidate"
      class="live-swap"
      @pointerdown="grab"
      @pointermove="showCandidate"
      @pointerup="drop"
      @pointercancel="drop"
      @lostpointercapture="drop"
      @pointerleave="swapDrag === undefined && endCandidate()"
      aria-label="单人替换试算"
    >
      <div class="swap-heading">
        <button data-pull="rosters-room" title="拖出全部名单" @click="emit('jump', 'rosters-room')">
          换人试算 <ArrowUpRight />
        </button>
        <label
          >换出
          <select v-model="exit" aria-label="选择换出委员">
            <option v-for="n in baseRoster" :key="n" :value="n">{{ shortName(n) }}</option>
          </select></label
        >
        <span>原名单 {{ signed(report.base.gap) }}</span>
      </div>
      <button
        v-for="v in choices"
        :key="v.id"
        :aria-pressed="v.id === active?.id"
        :data-replace="v.add[0]"
        class="swap-route"
        :class="{ previewed: v.id === pending }"
        @click="!$event.detail && store.setRoster(v.id === active?.id ? null : v.names)"
      >
        <span>换入 {{ shortName(v.add[0]) }}</span>
        <span class="gap-beam">
          <template v-if="v.gap !== null && report.base.gap !== null">
            <i
              class="stem"
              :style="{
                left: x(Math.min(v.gap, report.base.gap)) + '%',
                width: Math.abs(x(v.gap) - x(report.base.gap)) + '%',
              }"
            />
            <i class="observed" :style="{ left: x(report.base.gap) + '%' }" />
            <i class="alternative" :style="{ left: x(v.gap) + '%' }" />
          </template>
        </span>
        <b>{{ signed(v.gap) }}</b>
      </button>
      <span class="hover-swap" v-if="changeName" :style="{ top: changeName }" aria-hidden="true"></span>
      <button v-if="active" class="sim-undo" @click="store.setRoster(null)">
        <Undo2 /> 退出模拟 · {{ active.names.map(shortName).join('、') }} {{ signed(active.gap) }}
      </button>
      <small v-else>上下拖动预览 · 松开试换</small>
    </section>
  </div>
</template>
