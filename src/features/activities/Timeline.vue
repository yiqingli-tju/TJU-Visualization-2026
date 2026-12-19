<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CalendarRange, Check, MousePointer2, X } from '@lucide/vue'
import { shortName } from '../../shared/labels'
import { baseRoster } from '../../shared/store'
import { calendar, dayRange, type Day } from './model'
import { dateLabel, useAtlas } from './atlas'
import CoverageRibbon from './CoverageRibbon.vue'

const a = useAtlas()
const bands = ref(!!a.compare)
const ribbon = computed(() => !!a.compare && bands.value)
watch(
  () => a.mode,
  () => {
    bands.value = !!a.compare
    cancel()
    picking.value = false
  },
)
const plot = ref<HTMLDivElement>()
const byDate = new Map(calendar.map((d, i) => [d, i]))
const count = calendar.length
const at = (d: string) => byDate.get(d) ?? -1
const left = (i: number) => (100 * i) / count + '%'
const ticks = calendar.flatMap((d, i) =>
  d.endsWith('-01') || d.endsWith('-15') ? [{ i, d, month: d.endsWith('-01') }] : [],
)
const peak = computed(() => Math.max(1, ...a.travel.days.map((d) => d.visits.length)))
const tracks = computed(() =>
  a.people.map((p) => ({
    ...p,
    days: a.travel.days.filter((d) => d.name === p.name).sort((a, b) => a.date.localeCompare(b.date)),
  })),
)
const selection = computed(() => {
  const b = a.state.timeBrush
  if (!b || b[0].slice(0, 10) > calendar[count - 1] || b[1].slice(0, 10) < calendar[0]) return null
  return [
    Math.max(at(b[0].slice(0, 10)), 0),
    b[1].slice(0, 10) >= calendar[count - 1] ? count - 1 : at(b[1].slice(0, 10)),
  ]
})
const options = computed(() => {
  const trips = a.travel.journeys
  const tags = [
    { name: '无到访', rows: trips.filter((t) => !t.visits.length), always: !a.travel.hasTime },
    { name: '跨日', rows: trips.filter((t) => t.overnight), always: a.travel.hasTime },
    { name: '重叠', rows: trips.filter((t) => t.overlapIds.length), always: a.travel.hasTime },
    { name: '同刻', rows: trips.filter((t) => t.groups.some((g) => g.visits.length > 1)), always: true },
  ]
  return tags.filter((x) => x.always || x.rows.length)
})
const picking = ref(false)
const from = ref(''),
  to = ref('')
const temporary = ref<{
  x: number
  start: number
  end: number
  person: string
  id: number
  dragged: boolean
} | null>(null)
const cursor = ref<number | null>(null)
const range = computed(() => {
  const t = temporary.value
  if (t?.dragged) return [Math.min(t.start, t.end), Math.max(t.start, t.end)]
  return selection.value
})
function clearDates() {
  a.store.brushTime(null)
  picking.value = false
}
function openDates() {
  bands.value = false
  const b = a.state.timeBrush
  from.value = b?.[0].slice(0, 10) ?? calendar[0]
  to.value = b?.[1].slice(0, 10) ?? calendar[count - 1]
  picking.value = !picking.value
}
function brush(start: string, end: string) {
  a.store.brushTime(dayRange(start, end))
  picking.value = false
}
function index(e: PointerEvent) {
  const rect = plot.value!.getBoundingClientRect()
  return Math.max(0, Math.min(count - 1, Math.floor(((e.clientX - rect.left) / rect.width) * count)))
}
function start(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  const line = (e.target as HTMLElement).closest<HTMLElement>('[data-track]')
  if (!line) return
  const i = index(e)
  temporary.value = {
    start: i,
    end: i,
    x: e.clientX,
    person: line.dataset.track!,
    id: e.pointerId,
    dragged: false,
  }
  plot.value!.setPointerCapture(e.pointerId)
  a.clearHover()
}
function move(e: PointerEvent) {
  const t = temporary.value
  const i = index(e)
  cursor.value = i
  if (t && t.id === e.pointerId) {
    if (Math.abs(e.clientX - t.x) > 4 || i !== t.start) t.dragged = true
    t.end = i
    return
  }
  const line = (e.target as HTMLElement).closest<HTMLElement>('[data-track]')
  const day = a.travel.days.find((d) => d.name === line?.dataset.track && d.date === calendar[i]) ?? null
  if (day !== a.previewDay) {
    a.previewDay = day
    if (day?.journeys.length === 1) a.hover('trip', day.journeys[0].trip.trip_id)
    else a.store.hover(null)
  }
}
function finish(e: PointerEvent) {
  const t = temporary.value
  if (!t || e.pointerId !== t.id) return
  const i = index(e)
  cancel()
  if (t.dragged || i !== t.start) {
    brush(calendar[t.start], calendar[i])
    return
  }
  const d = a.travel.days.find((d) => d.name === t.person && d.date === calendar[i])
  if (d) a.openDay(d)
  else brush(calendar[i], calendar[i])
}
function cancel() {
  temporary.value = null
  cursor.value = null
  a.clearHover()
}
function leave() {
  if (!temporary.value) cancel()
}
watch(() => a.scope.source, cancel)
function focusTrip(d: Day) {
  const p = a.pane
  return p.kind === 'trip' && d.journeys.some((j) => j.trip.trip_id === p.id)
}
function hot(d: Day) {
  return (
    d === a.previewDay ||
    d.visits.some((v) => a.hovered('visit', v.visit_id) || a.cityPlaces.has(v.place_id)) ||
    d.journeys.some((j) => a.hovered('trip', j.trip.trip_id))
  )
}
function marked(d: Day) {
  return d.visits.some(a.lit) || d.journeys.some((j) => a.marked('trip', j.trip.trip_id) === 'direct')
}
function base(d: Day) {
  return a.compare && d.visits.length
    ? (100 * d.visits.filter((v) => !a.extraIds.has(v.visit_id)).length) / d.visits.length + '%'
    : '100%'
}
function flag(name: string) {
  const next = a.state.roster
  if (!next) return ''
  const member = baseRoster.includes(name)
  return next.includes(name) ? (member ? '留' : '入') : member ? '出' : ''
}
</script>

<template>
  <section class="oa-surface time-lanes" aria-label="出行时间线">
    <header class="oa-line">
      <div class="time-heading">
        <h2 v-if="!ribbon">
          出行时间线
          <small
            >{{ calendar[0].slice(0, 4) }}.{{ dateLabel(calendar[0]) }} –
            {{ dateLabel(calendar[count - 1]) }}</small
          >
        </h2>
        <h2 v-else>哪些行程缺少地点？</h2>
        <span v-if="!ribbon" class="oa-hint"><MousePointer2 />拖选日期高亮到访，点柱查看行程</span>
      </div>
      <div class="time-controls">
        <div v-if="a.compare" class="track-switch">
          <button :aria-pressed="ribbon" @click="bands = true">行程色带</button>
          <button :aria-pressed="!ribbon" @click="bands = false">时间线</button>
        </div>
        <template v-if="a.state.timeBrush">
          <button class="oa-pill on" aria-pressed="true" @click="openDates">
            <CalendarRange />{{ dateLabel(a.state.timeBrush[0]) }} – {{ dateLabel(a.state.timeBrush[1]) }} ·
            {{ a.store.selection.brushed }} 条到访
          </button>
          <button class="oa-link" aria-label="清除时间刷选" @click="clearDates"><X />清除</button>
        </template>
        <button class="oa-pill" v-else-if="!ribbon" @click="openDates"><CalendarRange />选择日期</button>
      </div>
    </header>
    <CoverageRibbon v-if="ribbon" />
    <div v-show="!ribbon">
      <form v-if="picking" class="date-form" @submit.prevent="brush(from, to)">
        <input
          type="date"
          aria-label="刷选起始日期"
          required
          v-model="from"
          :min="calendar[0]"
          :max="calendar[count - 1]"
        />
        至
        <input
          type="date"
          aria-label="刷选结束日期"
          required
          v-model="to"
          :min="from || calendar[0]"
          :max="calendar[count - 1]"
        />
        <button class="oa-pill" :disabled="!from || !to || from > to"><Check />应用日期</button>
        <button type="button" v-for="d in a.board.dates" :key="d" class="oa-link" @click="brush(d, d)">
          {{ dateLabel(d) }} 当日
        </button>
      </form>
      <div class="lane-layout">
        <div class="names">
          <span class="lane-cap">委员</span>
          <button
            v-for="p in tracks"
            :key="p.name"
            :data-lane="p.name"
            :data-mark="a.marked('member', p.name) ?? undefined"
            :class="{ focused: a.focus === p.name, over: a.hovered('member', p.name) }"
            @click="a.selectPerson(p.name)"
            @pointerenter="a.hover('member', p.name)"
            @pointerleave="a.clearHover()"
          >
            <span>{{ p.name }}</span
            ><span>{{ shortName(p.name) }}</span
            ><em v-if="flag(p.name)">{{ flag(p.name) }}</em>
          </button>
        </div>
        <div
          class="time-plot"
          ref="plot"
          data-testid="brush-area"
          @pointerdown="start"
          @pointermove="move"
          @pointerup="finish"
          @pointerleave="leave"
          @pointercancel="cancel"
        >
          <div class="lane-cap axis">
            <div
              v-for="tick in ticks"
              :key="tick.i"
              :style="{ left: left(tick.i) }"
              :class="{ major: tick.month, last: tick.i > count - 5 }"
            >
              {{ tick.month ? Number(tick.d.slice(5, 7)) + '月' : dateLabel(tick.d) }}
            </div>
          </div>
          <div class="grid-lines">
            <i
              v-for="tick in ticks"
              :key="tick.i"
              :style="{ left: left(tick.i) }"
              :class="{ major: tick.month }"
            />
            <div
              v-if="range"
              class="window"
              :style="{ left: left(range[0]), width: left(range[1] - range[0] + 1) }"
            />
            <div v-if="cursor !== null" class="cross" :style="{ left: left(cursor + 0.5) }" />
          </div>
          <div
            v-for="p in tracks"
            :key="p.name"
            class="track"
            :data-track="p.name"
            :class="{ fade: a.focus && a.focus !== p.name }"
          >
            <button
              v-for="d in p.days"
              :key="d.date"
              class="stem"
              :data-date="d.date"
              :class="{
                hot: hot(d),
                marked: marked(d),
                faint: a.highlighted && !marked(d),
                focused: focusTrip(d),
              }"
              :aria-label="
                p.name + ' ' + d.date + ' · ' + d.visits.length + ' 条到访，' + d.journeys.length + ' 次行程'
              "
              :style="{ left: left(at(d.date)), width: left(1) }"
              @click="$event.detail === 0 && a.openDay(d)"
              @focus="a.previewDay = d"
              @blur="a.previewDay = null"
            >
              <i v-if="d.visits.length" :style="{ height: 3 + (d.visits.length / peak) * 17 + 'px' }"
                ><em :style="{ height: base(d) }"
              /></i>
              <b v-if="d.empty.length" />
            </button>
          </div>
          <div
            class="cursor-label"
            v-if="cursor !== null"
            :style="{ left: 'clamp(70px, ' + left(cursor + 0.5) + ', 100% - 70px)' }"
          >
            <template v-if="temporary?.dragged && range"
              >{{ dateLabel(calendar[range[0]]) }} – {{ dateLabel(calendar[range[1]]) }}</template
            >
            <template v-else
              >{{ dateLabel(calendar[cursor])
              }}<span v-if="a.previewDay">
                · {{ shortName(a.previewDay.name) }}<br />{{ a.previewDay.visits.length }} 到访 ·
                {{ a.previewDay.journeys.length }} 行程</span
              ></template
            >
          </div>
        </div>
        <div class="tallies">
          <div class="lane-cap"><span>行程</span><span>到访</span></div>
          <button
            v-for="p in tracks"
            :key="p.name"
            @click="
              a.list(
                p.name + ' 的行程',
                a.travel.journeys.filter((j) => j.trip.person_id === p.name).map((j) => j.trip.trip_id),
              )
            "
          >
            <span>{{ p.trips }}</span
            ><span>{{ p.visits }}</span>
          </button>
        </div>
      </div>
      <div class="oa-line foot">
        <div class="legend">
          <span><i />每日到访 · 最高 {{ peak }} 条</span>
          <span v-if="a.compare"><i class="added" />新增</span>
          <span v-if="!a.travel.hasTime"><b />无到访行程</span>
          <span v-if="a.highlighted"><i class="mark" />已高亮</span>
        </div>
        <div class="tags">
          <button
            v-for="o in options"
            :key="o.name"
            :disabled="!o.rows.length"
            :title="'查看' + o.name + '行程'"
            @click="
              a.list(
                o.name + '行程',
                o.rows.map((j) => j.trip.trip_id),
                true,
              )
            "
          >
            {{ o.name }} <b>{{ o.rows.length }}</b> 次
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.track-switch {
  display: flex;
  padding: 3px;
  gap: 2px;
  background: var(--oa-soft);
  border: var(--oa-rule);
  border-radius: var(--oa-radius);
}
.track-switch button {
  border-radius: var(--oa-radius);
  color: var(--oa-muted);
  font-size: 12px;
  padding: 4px 13px;
  min-height: 25px;
}
.track-switch button[aria-pressed='true'] {
  background: var(--oa-action);
  color: var(--oa-on-action);
}
:global(.oa[data-skin='night'] .time-plot .stem i) {
  border-radius: 0;
  width: 53%;
  background: var(--oa-extra);
}
:global(.oa[data-skin='night'] .time-plot .stem i em) {
  background: linear-gradient(#85e8eb, #318996);
}
:global(.oa[data-skin='night'] .time-plot .stem:is(.marked, .hot, .focused) i em) {
  background: #ffcb75;
}
:global(.oa[data-skin='night'] .time-plot .stem.marked i) {
  background: #ffcb75;
}
:global(.oa[data-skin='night'] .time-lanes .legend .mark) {
  background: #ffcb75;
}
:global(.oa[data-skin='paper'] .time-plot .stem i) {
  border-radius: 0;
}
.time-lanes {
  padding: 15px clamp(13px, 1.5vw, 24px) 11px;
  margin-top: var(--oa-space);
  --row-h: clamp(26px, 3.25vh, 35px);
  --cap-h: 26px;
  overflow: visible;
}
.time-heading,
.time-controls,
.tags,
.legend,
.legend span,
.time-heading span,
.date-form {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.time-heading {
  gap: 17px;
}
.time-heading svg {
  width: 13px;
  height: 13px;
}
.date-form {
  margin: 10px 0;
  font-size: 12px;
}
.date-form input {
  font: inherit;
  padding: 4px;
  border-radius: 5px;
  border: 1px solid var(--oa-line);
  background: var(--oa-panel);
  min-height: 28px;
}
.lane-layout {
  display: grid;
  grid-template-columns: clamp(110px, 12%, 175px) minmax(0, 1fr) 96px;
  gap: 12px;
  align-items: start;
  margin-top: 5px;
}
.lane-cap {
  font-size: 11px;
  color: var(--oa-muted);
  display: flex;
  align-items: center;
  height: var(--cap-h);
}
.names button,
.tallies button,
.track {
  height: var(--row-h);
  width: 100%;
  font-size: 12px;
  border-bottom: 1px solid var(--oa-grid);
}
.names button {
  justify-content: flex-start;
  white-space: nowrap;
  border-radius: 4px;
  font-weight: 520;
  line-height: 1.15;
  letter-spacing: -0.015em;
  padding-left: 5px;
  gap: 4px;
}
.names button span:nth-child(2) {
  display: none;
}
.names button em {
  font-style: normal;
  font-size: 10px;
  color: var(--oa-accent);
  background: var(--oa-accent-soft);
  padding: 2px;
}
.names button:hover,
.names button.over,
.names button.focused,
.tallies button:hover {
  background: var(--oa-hover);
  color: var(--oa-pine);
}
.names button[data-mark] {
  box-shadow: inset 3px 0 var(--oa-blue);
  color: var(--oa-blue);
  background: var(--oa-blue-soft);
}
.tallies button,
.tallies .lane-cap {
  display: grid;
  text-align: right;
  grid-template-columns: 1fr 1fr;
}
.tallies button span:last-child {
  color: var(--oa-pine);
  font-weight: 650;
}
.time-plot {
  position: relative;
  touch-action: none;
  user-select: none;
  cursor: crosshair;
}
.axis div {
  position: absolute;
  font-size: 10px;
  color: var(--oa-muted);
  transform: translateX(-50%);
  pointer-events: none;
  white-space: nowrap;
}
.axis .major {
  font-weight: 650;
  color: var(--oa-ink);
  font-size: 11px;
}
.axis .last {
  transform: translateX(-70%);
}
.grid-lines {
  position: absolute;
  inset: var(--cap-h) 0 0;
  pointer-events: none;
}
.grid-lines > i {
  position: absolute;
  height: 100%;
  border-left: 1px dashed var(--oa-grid);
}
.grid-lines > i.major {
  border-left: 1px solid var(--oa-line);
}
.track {
  position: relative;
  display: block;
  transition: opacity 0.15s;
}
.track:nth-child(odd) {
  background: #40807708;
}
.track.fade .stem:not(.marked, .focused, .hot) {
  opacity: 0.42;
}
.stem {
  position: absolute;
  height: 100%;
  bottom: 0;
  display: flex;
  align-items: flex-end;
  cursor: crosshair;
}
.stem i {
  background: var(--oa-extra);
  display: flex;
  align-items: flex-end;
  width: 72%;
  min-width: 2px;
  max-width: 10px;
  pointer-events: none;
  border-radius: 2px 2px 0 0;
  overflow: hidden;
}
.stem i em {
  width: 100%;
  background: var(--oa-old);
}
.stem b,
.legend b {
  border: 1px solid var(--oa-faint);
  background: var(--oa-panel);
  border-radius: 2px;
  width: 6px;
  height: 6px;
}
.stem b {
  position: absolute;
  bottom: 0;
}
.stem.faint {
  opacity: 0.34;
}
.stem.marked i,
.stem.marked i em,
.stem.marked b,
.legend i.mark {
  background: var(--oa-blue);
}
.stem.hot,
.stem.focused {
  opacity: 1;
  background: var(--oa-blue-soft);
  outline: 1px solid var(--oa-blue);
}
.stem.hot i,
.stem.hot i em,
.stem.focused i,
.stem.focused i em {
  background: var(--oa-blue);
}
.window {
  height: 100%;
  background: color-mix(in srgb, var(--oa-blue) 12%, transparent);
  position: absolute;
  border-inline: 1.4px solid var(--oa-blue);
}
.cross {
  height: 100%;
  position: absolute;
  width: 1px;
  background: var(--oa-faint);
  z-index: 2;
}
.cursor-label {
  position: absolute;
  bottom: calc(100% - 17px);
  background: #162f37ed;
  color: white;
  border-radius: 6px;
  font-size: 11px;
  line-height: 1.6;
  white-space: nowrap;
  text-align: center;
  z-index: 4;
  transform: translateX(-50%);
  padding: 5px 9px;
  pointer-events: none;
}
.foot {
  padding-top: 10px;
}
.legend,
.tags {
  gap: 14px;
}
.legend span,
.tags button {
  color: var(--oa-muted);
  gap: 5px;
  font-size: 11px;
}
.legend i {
  background: var(--oa-old);
  width: 7px;
  height: 10px;
  border-radius: 2px;
}
.legend i.added {
  background: var(--oa-extra);
}
.tags button {
  padding: 3px 6px;
  background: var(--oa-soft);
  border-radius: 4px;
}
.tags button b {
  color: var(--oa-ink);
}
.tags button:hover {
  background: var(--oa-hover);
}
@media (min-width: 761px) and (max-height: 805px) {
  .time-lanes {
    --row-h: 24px;
    padding-block: 10px 8px;
  }
  .foot {
    padding-top: 7px;
  }
}
@media (max-width: 1100px) {
  .lane-layout {
    grid-template-columns: 104px 1fr 78px;
    gap: 10px;
  }
  .names button {
    font-size: 11px;
  }
  .names button:has(em) span:first-child {
    display: none;
  }
  .names button:has(em) span:nth-child(2) {
    display: inline;
  }
}
@media (max-width: 760px) {
  .time-lanes {
    --row-h: 31px;
  }
  .lane-layout {
    grid-template-columns: 58px 1fr 38px;
    gap: 4px;
  }
  .names button span:first-child,
  .tallies span:first-child,
  .axis div:not(.major),
  .time-heading svg {
    display: none;
  }
  .names button span:nth-child(2) {
    display: inline;
  }
  .tallies button,
  .tallies .lane-cap {
    display: flex;
    justify-content: flex-end;
  }
  .time-heading {
    gap: 3px;
    flex-direction: column;
    align-items: flex-start;
  }
  .axis div:first-child {
    transform: none;
  }
  .axis div.last {
    transform: translateX(-100%);
  }
  .tags,
  .legend {
    gap: 7px;
  }
  .names button {
    padding-left: 3px;
  }
}
</style>
