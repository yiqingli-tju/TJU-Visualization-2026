<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { visible } from '../../shared/data'
import { calendar } from '../activities/model'
import { stamp, materials, type Material, type PersonLog, type Passage, type Moment } from './model'
import { clamp } from './geometry'
const props = defineProps<{
  log: PersonLog
  trip: Passage
  moment: Moment
  source?: Material
  constrained?: boolean
}>()
const emit = defineEmits<{ choose: [day: number]; preview: [day?: number] }>()
const chart = ref<HTMLButtonElement>()
const preview = ref<number>()
const pointer = ref<number>()
const tripDay = computed(() => calendar.indexOf(props.moment.day))
const focus = computed(() => preview.value ?? tripDay.value)
const here = computed(() => new Set(props.moment.points.map((p) => p.place_id)))
const marks = computed(() =>
  props.log.days.flatMap(({ visits }, col) =>
    visits
      .filter((v) => !props.source || visible(v, props.source))
      .map((visit, row) => ({
        id: visit.visit_id,
        col,
        row,
        lit: props.source ? visit.trip_id === props.trip.id : here.value.has(visit.place_id),
      })),
  ),
)
const matches = computed(() => marks.value.filter((r) => r.lit).length)
const details = computed(() => {
  const { date, visits } = props.log.days[focus.value]
  const [tour, fish] = materials.slice(0, 2).map((source) => visits.filter((v) => visible(v, source)).length)
  return stamp(date) + '　记者 ' + visits.length + '　TROUT ' + tour + '　FILAH ' + fish
})
function hit(e: PointerEvent) {
  const r = chart.value!.getBoundingClientRect()
  return clamp(Math.floor(((e.clientX - r.left) * calendar.length) / r.width), 0, calendar.length - 1)
}
function down(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  pointer.value = e.pointerId
  chart.value?.setPointerCapture(e.pointerId)
  track(e)
}
function track(e: PointerEvent) {
  if (props.source || (e.pointerType !== 'mouse' && pointer.value === undefined)) return
  preview.value = hit(e)
  if (e.pointerId === pointer.value && props.log.days[preview.value].visits.length)
    emit('preview', preview.value)
}
function done(e: PointerEvent) {
  if (e.pointerId !== pointer.value) return
  pointer.value = undefined
  if (e.type === 'pointerup') {
    preview.value = hit(e)
    if (props.log.days[preview.value].visits.length) emit('choose', preview.value)
  } else preview.value = undefined
  emit('preview')
}
function step(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    preview.value = undefined
    return
  }
  const direction = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!direction) return
  e.preventDefault()
  for (let i = focus.value + direction; i >= 0 && i < calendar.length; i += direction) {
    if (props.log.days[i].visits.length) {
      preview.value = i
      return
    }
  }
}
watch(
  () => [props.trip.id, props.moment.time, props.log],
  () => {
    if (pointer.value === undefined) preview.value = undefined
  },
)
</script>
<template>
  <div class="daily-field" :class="{ tiny: source }">
    <div class="day-head" v-if="!source">
      <b>记者版{{ constrained ? ' · 范围内' : ' · 全期' }} {{ log.points.length }} 条</b>
      <span>同地 {{ matches }} 条</span>
    </div>
    <component
      :is="source ? 'div' : 'button'"
      ref="chart"
      class="point-days"
      :aria-label="source ? undefined : '逐日查看记录，左右键选择日期，回车定位行程。' + details"
      @pointermove="track"
      @pointerleave="pointer === undefined && (preview = undefined)"
      @pointerdown="!source && down($event)"
      @pointerup="!source && done($event)"
      @pointercancel="!source && done($event)"
      @blur="preview = undefined"
      @keydown="!source && step($event)"
      @click="!source && $event.detail === 0 && emit('choose', focus)"
    >
      <svg :viewBox="'0 0 ' + calendar.length * 4 + ' 84'" preserveAspectRatio="none" aria-hidden="true">
        <rect
          v-for="p in marks"
          :key="p.id"
          :x="p.col * 4 + 0.5"
          :y="79 - p.row * 6"
          :width="p.lit ? 3.5 : 2.88"
          height="4.2"
          :class="{ lit: p.lit }"
        />
      </svg>
      <i
        v-if="!source"
        :style="{ left: (100 * (focus + 0.5)) / calendar.length + '%' }"
        :class="{ reading: preview !== undefined }"
      ></i>
    </component>
    <div v-if="!source || source === 'journalist'" class="day-ends">
      <span>{{ stamp(calendar[0]) }}</span>
      <b
        v-if="!source && focus > 24 && focus < calendar.length - 24"
        :style="{ left: (100 * (focus + 0.5)) / calendar.length + '%' }"
        >{{ stamp(calendar[focus]) }}</b
      >
      <span>{{ stamp(calendar.at(-1)!) }}</span>
    </div>
    <div class="axis-note" v-if="!source" aria-live="polite">
      {{ preview === undefined ? '按日排列 · 每点一条到访' : details }}
    </div>
  </div>
</template>
<style scoped>
.daily-field {
  width: 100%;
  font-size: clamp(12px, 1vw, 15px);
  line-height: 1.4;
  position: relative;
  color: var(--book-ink);
  user-select: none;
}
.day-head,
.day-ends {
  display: flex;
  justify-content: space-between;
  align-items: center;
  position: relative;
  gap: 5px;
}
.day-head b {
  font-weight: 560;
}
.day-head span {
  color: var(--book-action);
  font-weight: 580;
}
.point-days {
  height: clamp(50px, 6.25vh, 76px);
  width: 100%;
  position: relative;
  margin: 3px 0;
  display: block;
  cursor: crosshair;
  touch-action: pan-y;
}
.point-days svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  fill: var(--book-muted);
}
.point-days .lit {
  fill: var(--book-action);
}
.point-days i {
  position: absolute;
  bottom: -4px;
  width: 1px;
  height: 6px;
  background: currentColor;
}
.point-days i.reading {
  height: calc(100% + 4px);
  background: color-mix(in srgb, var(--book-ink) 58%, transparent);
}
.day-ends,
.axis-note {
  font: 450 clamp(11px, 0.85vw, 13px) / 1.5 var(--book-mono);
  color: var(--book-muted);
}
.day-ends b {
  position: absolute;
  transform: translateX(-50%);
  color: var(--book-ink);
  font-weight: 540;
}
.axis-note {
  text-align: center;
  margin-top: 5px;
  font-family: inherit;
  white-space: nowrap;
}
.tiny .point-days {
  height: clamp(36px, 5.2vh, 62px);
  pointer-events: none;
  margin: 0;
}
.tiny .day-ends {
  position: absolute;
  inset: calc(100% + 3px) 0 auto;
}
</style>
