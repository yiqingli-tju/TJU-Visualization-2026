<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { arc } from 'd3'
import { ArrowDown, Expand, X } from '@lucide/vue'
import { members } from '../../shared/store'
import { shortName } from '../../shared/labels'
import { calendar, dayRange, dialAngle, dialIndex } from './model'
import { dateLabel, useAtlas } from './atlas'

defineEmits<{ expand: []; timeline: [] }>()
const a = useAtlas()
const face = ref<SVGSVGElement>()
// 颜色顺序与共享委员顺序一致。筛去一个人时仍保留空轨道。
const colors = ['#adeeda', '#84e3d9', '#61d3dc', '#68bcde', '#90abed', '#b7aff5']
const n = calendar.length
const radius = (row: number) => 267 + 15 * row
const dates = new Map(calendar.map((d, i) => [d, i]))
const ring = arc()
function band(r: number, R: number, start = -0.5, stop = n - 0.5) {
  return (
    ring({ innerRadius: r, outerRadius: R, startAngle: dialAngle(start), endAngle: dialAngle(stop) }) ?? ''
  )
}
function polar(r: number, i: number) {
  const angle = dialAngle(i)
  return { x: r * Math.sin(angle), y: -r * Math.cos(angle) }
}
const monthArcs = ['04', '05', '06', '07'].map((m, index) => {
  const start = calendar.findIndex((d) => d.slice(5, 7) === m)
  const end = start + calendar.filter((d) => d.slice(5, 7) === m).length - 1
  const label = polar(383, (start + end) / 2)
  return {
    start,
    end,
    m,
    name: ['四月', '五月', '六月', '七月'][index],
    label,
    path: band(367, 368, start - 0.3, end + 0.3),
  }
})
const slots = computed(() => new Map(a.travel.days.map((d) => [d.name + '|' + d.date, d])))
const lanes = computed(() =>
  members.map((name, r) => {
    const person = a.people.find((p) => p.name === name)
    const days = a.travel.days
      .filter((d) => d.name === name)
      .map((day) => {
        const i = dates.get(day.date)!
        return { i, day, angle: (180 * dialAngle(i)) / Math.PI, visits: day.visits.length }
      })
    return {
      r,
      name,
      days,
      color: colors[r],
      count: person?.visits,
      orbit: band(radius(r) - 0.4, radius(r) + 0.4),
    }
  }),
)
const peak = computed(() => Math.max(1, ...a.travel.days.map((d) => d.visits.length)))
const drag = ref<{ id: number; from: number; to: number; lane: number } | null>(null)
const cursor = ref<{ index: number; lane: number } | null>(null)
const preview = computed(() => {
  const hover = cursor.value
  if (!hover) return null
  const name = members[hover.lane],
    date = calendar[hover.index]
  const day = slots.value.get(name + '|' + date)
  return { name, date, day }
})
const current = computed(() => {
  if (drag.value) return [Math.min(drag.value.from, drag.value.to), Math.max(drag.value.from, drag.value.to)]
  const b = a.state.timeBrush
  if (!b || b[1].slice(0, 10) < calendar[0] || b[0].slice(0, 10) > calendar[n - 1]) return
  return [dates.get(b[0].slice(0, 10)) ?? 0, dates.get(b[1].slice(0, 10)) ?? n - 1]
})
const personOver = computed(
  () => preview.value?.name || members.find((name) => a.hovered('member', name)) || a.focus,
)
function hit(e: PointerEvent) {
  const box = face.value!.getBoundingClientRect()
  const x = ((e.clientX - box.left) * 800) / box.width - 400,
    y = ((e.clientY - box.top) * 800) / box.height - 400
  const index = dialIndex(x, y)
  if (index === null) return
  return { index, lane: Math.max(0, Math.min(5, Math.floor((Math.hypot(x, y) - 264) / 15))) }
}
function down(e: PointerEvent) {
  const point = hit(e)
  if (!point || !e.isPrimary || e.button !== 0) return
  ;(e.currentTarget as SVGPathElement).setPointerCapture(e.pointerId)
  a.clearHover()
  cursor.value = null
  drag.value = { id: e.pointerId, from: point.index, to: point.index, lane: point.lane }
}
function move(e: PointerEvent) {
  const point = hit(e)
  if (drag.value) {
    if (point && drag.value.id === e.pointerId) drag.value.to = point.index
    return
  }
  if (!point) return clear()
  if (point.index === cursor.value?.index && point.lane === cursor.value.lane) return
  cursor.value = point
  const day = preview.value?.day
  a.previewDay = day ?? null
  if (day?.journeys.length === 1) a.hover('trip', day.journeys[0].trip.trip_id)
  else a.store.hover(null)
}
function clear() {
  cursor.value = null
  drag.value = null
  a.clearHover()
}
function up(e: PointerEvent) {
  const gesture = drag.value
  if (!gesture || gesture.id !== e.pointerId) return
  const j = hit(e)?.index ?? gesture.to
  const day = slots.value.get(members[gesture.lane] + '|' + calendar[gesture.from])
  clear()
  if (j === gesture.from && day) a.openDay(day)
  else a.store.brushTime(dayRange(calendar[gesture.from], calendar[j]))
}
onBeforeUnmount(clear)
</script>
<template>
  <svg
    ref="face"
    class="dial"
    viewBox="-400 -400 800 800"
    aria-label="出行日历，3 月 31 日至 8 月 2 日，顺时针逐日排列"
    role="img"
  >
    <g fill="currentColor">
      <circle r="256" fill="none" stroke="currentColor" stroke-width=".6" opacity=".45" />
      <circle r="252" fill="none" stroke="currentColor" stroke-dasharray="1.6 5" opacity=".5" />
      <path v-for="m in monthArcs" :key="m.m" :d="m.path" opacity=".6" />
      <text v-for="m in monthArcs" :key="m.name" v-bind="m.label" class="month">{{ m.name }}</text>
      <g v-for="(d, i) in calendar" :key="d" :transform="'rotate(' + (180 * dialAngle(i)) / Math.PI + ')'">
        <path
          :d="d.endsWith('01') || d.endsWith('15') ? 'M0 -357V-372' : 'M0 -357V-362'"
          stroke="currentColor"
          opacity=".85"
        />
      </g>
      <path
        v-if="current"
        :d="band(260, 366, current[0] - 0.5, current[1] + 0.5)"
        fill="var(--oa-accent)"
        opacity=".23"
      />
      <path
        v-if="cursor"
        :d="band(260, 366, cursor.index - 0.5, cursor.index + 0.5)"
        fill="#ffffff"
        opacity=".24"
      />
      <g
        v-for="l in lanes"
        :key="l.name"
        :data-orbit="l.name"
        :opacity="personOver && l.name !== personOver ? 0.36 : 1"
      >
        <path :d="l.orbit" :fill="l.color" opacity=".35" />
        <text x="0" :y="-radius(l.r) - 4" :fill="l.color" class="dial-name">{{ shortName(l.name) }}</text>
        <g
          v-for="d in l.days"
          :key="d.i"
          :transform="'rotate(' + d.angle + ') translate(0 ' + -radius(l.r) + ')'"
          :opacity="current && (d.i < current[0] || d.i > current[1]) ? 0.25 : 1"
          :fill="
            (current && d.i >= current[0] && d.i <= current[1]) ||
            d.day.visits.some(a.lit) ||
            a.previewDay === d.day
              ? 'var(--oa-accent)'
              : l.color
          "
        >
          <rect
            v-if="d.visits"
            :y="-2 - (10 * d.visits) / peak"
            x="-3"
            width="6"
            :height="2 + (10 * d.visits) / peak"
            rx="1"
          />
          <circle
            v-if="d.day.empty.length"
            :cy="d.visits ? -12 : -5"
            r="2.8"
            stroke="currentColor"
            fill="var(--oa-bg)"
          />
        </g>
      </g>
      <text x="-120" y="-359" class="date">08.02</text>
      <text x="120" y="-359" class="date">03.31</text>
      <path d="M-80 -367H-54M54 -367H80L75 -372M80 -367L75 -362" stroke="var(--oa-accent)" fill="none" />
      <text x="0" y="-369" class="date">2040</text>
    </g>
    <path
      data-testid="dial-brush"
      class="hit"
      :d="band(258, 373)"
      fill="transparent"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="clear"
      @pointerleave="!drag && clear()"
    />
  </svg>
  <div class="dial-notes">
    <div class="orbit-head">到访日历<span>由内向外 · 条</span></div>
    <div class="dial-legend">
      <button
        v-for="l in lanes"
        :key="l.name"
        :aria-label="'聚焦行程 ' + l.name"
        :disabled="l.count === undefined"
        :aria-pressed="a.focus === l.name"
        :class="{ over: personOver === l.name }"
        @click="a.selectPerson(l.name)"
        @pointerenter="a.hover('member', l.name)"
        @pointerleave="a.clearHover()"
      >
        <i :style="{ borderColor: l.color }" />{{ l.name }}<b>{{ l.count ?? '—' }}</b>
      </button>
    </div>
    <div class="dial-read">
      <template v-if="drag || (!preview && current)">
        <strong v-if="current"
          >{{ dateLabel(calendar[current[0]]) }} – {{ dateLabel(calendar[current[1]]) }}</strong
        >
        <button v-if="!drag" class="oa-link" @click="a.store.brushTime(null)"><X />取消时段</button>
        <span v-else>松开高亮这几天的到访</span>
      </template>
      <template v-else-if="preview">
        <strong>{{ dateLabel(preview.date) }}　{{ shortName(preview.name) }}</strong>
        <span
          >{{ preview.day?.visits.length ?? 0 }} 条到访 ·
          {{ preview.day?.journeys.length ?? 0 }} 次相关行程</span
        >
      </template>
      <template v-else>
        <strong>顺时针读，沿弧拖选</strong>
        <span>短柱越长，当日到访越多。点柱查看行程，空圈表示行程缺少到访。</span>
      </template>
    </div>
    <div class="dial-links">
      <button class="oa-link" @click="$emit('expand')"><Expand />展开地图</button>
      <button class="oa-link" @click="$emit('timeline')"><ArrowDown />线性时间轴</button>
    </div>
  </div>
</template>
<style scoped>
.dial {
  position: absolute;
  width: 100%;
  inset: 0;
  pointer-events: none;
  overflow: visible;
  color: #96c6d3;
  text-anchor: middle;
  font: 13px var(--oa-mono);
  z-index: 2;
}
.hit {
  pointer-events: all;
  touch-action: none;
  cursor: crosshair;
}
.month {
  font: 550 15px var(--oa-display);
  letter-spacing: 0.14em;
  dominant-baseline: middle;
  fill: #b0d6dc;
}
.date {
  font-size: 14px;
  fill: var(--oa-accent);
}
.dial-name {
  font-size: 11px;
  letter-spacing: 0.05em;
}
.dial-notes {
  position: absolute;
  left: calc(100% + 1.25vw);
  top: 50%;
  transform: translateY(-50%);
  width: clamp(175px, 15.2vw, 247px);
  color: var(--oa-muted);
}
.orbit-head,
.dial-legend button,
.dial-links {
  display: flex;
  align-items: center;
  gap: 7px;
}
.orbit-head {
  font-size: 16px;
  color: var(--oa-ink);
  font-weight: 620;
  justify-content: space-between;
  margin-bottom: 14px;
}
.orbit-head span {
  font-size: 11px;
  font-weight: 400;
  color: var(--oa-muted);
}
.dial-legend button {
  width: 100%;
  padding: 8px 0;
  font-size: 13px;
  color: var(--oa-ink);
  text-align: left;
}
.dial-legend button b {
  margin-left: auto;
  font: 13px var(--oa-mono);
}
.dial-legend button i {
  width: 11px;
  height: 11px;
  border: 2px solid;
  border-radius: 50%;
  border-left-color: transparent !important;
  transform: rotate(-45deg);
}
.dial-legend button:is(.over, :hover, [aria-pressed='true']) {
  color: var(--oa-accent);
}
.dial-read {
  margin: 25px 0 16px;
  min-height: 88px;
  line-height: 1.8;
  font-size: 12px;
}
.dial-read strong {
  display: block;
  color: var(--oa-accent);
  font-size: 14px;
  font-weight: 560;
}
.dial-links {
  gap: 18px;
  flex-wrap: wrap;
}
@media (max-width: 1000px) {
  .dial-notes {
    position: static;
    transform: none;
    width: 100%;
    padding: 6px 0;
  }
  .dial-legend {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 18px;
  }
  .dial-legend button {
    font-size: 12px;
    padding: 3px 0;
  }
  .dial-read {
    margin: 6px 0;
    min-height: 0;
  }
  .dial-read strong {
    display: inline;
    margin-right: 10px;
  }
  .orbit-head {
    margin: 0 0 5px;
  }
}
@media (max-width: 600px) {
  .dial-name {
    display: none;
  }
  .month,
  .date {
    font-size: 21px;
  }
  .dial-legend button i {
    width: 8px;
    height: 8px;
  }
}
@media (max-width: 390px) {
  .dial-legend button {
    font-size: 11px;
    gap: 3px;
  }
}
</style>
