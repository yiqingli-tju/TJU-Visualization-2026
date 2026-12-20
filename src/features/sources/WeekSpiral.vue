<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { useInvestigation } from '../../shared/store'
import { type Aligned, type Unit } from './alignment'
import { dateModes, polar, strand, weekly, calendar } from './week'
const props = defineProps<{ rows: Aligned[]; kind: Unit }>()
const emit = defineEmits<{ mark: [rows: Aligned[], label: string]; map: [] }>()
const s = useInvestigation()
const mode = computed(() => s.state.weekSubset ?? 'all')
const result = computed(() => weekly(props.rows, mode.value))
const hover = ref<number | null>(null)
const hit = computed(() => s.state.highlight.find((r) => r.kind === props.kind))
const active = computed(() => {
  const list = result.value.days
  const day = s.state.weekDate
  if (day) {
    const match = list.find((x) => x.date === day)
    if (match) return match
  }
  return list.find((x) => x.hits.some((r) => r.id === hit.value?.id)) ?? result.value.peak
})
// The initial date is often inferred from the peak. Capture that date before
// changing the sample so the readout doesn't silently switch weekdays.
const activeDate = computed(() => active.value.date)
defineExpose({ activeDate })
function changeYears(k: keyof typeof dateModes) {
  hover.value = null
  s.change('周分布 · ' + dateModes[k], { weekSubset: k, weekDate: activeDate.value })
}
const detail = computed(() => (hover.value === null ? active.value : result.value.days[hover.value]))
const selectedDay = computed(() => result.value.summary[detail.value.weekday])
const order = [1, 2, 3, 4, 5, 6, 0]
const lanes = [2, 1, 0]
const titles = ['旅游方', '渔业方', '记者版']
const emptySources = computed(() => titles.filter((_, i) => !result.value.totals[i]).join('、'))
const fonts = ['TROUT', 'FILAH', 'Journalist']
const percent = (v: number | null) => (v === null ? '—' : (v * 100).toFixed(1) + '%')
const axes = order.map((i) => {
  const d = i - calendar[0].weekday
  return { day: i, label: polar(d, 346), from: polar(d - 0.5, 48), to: polar(d - 0.5, 325) }
})
const rails = calendar.map((day, i) => ({
  d: strand(i, 1, 1),
  lines: [0, 1, 2].map((t) => strand(i, t, 1)),
  name: day.date,
}))
const cycles = computed(() =>
  result.value.days.map((d) => ({
    ...d,
    values: d.counts.map((n, j) => strand(d.index, j, n / result.value.limit)),
  })),
)
const name = computed(() => (props.kind === 'visit' ? '到访' : '行程'))
const choose = (i: number) => {
  const d = calendar[i]
  if (!d) return
  hover.value = null
  s.change('螺旋图 · ' + d.date, { weekDate: d.date })
}
function pickWeekday(id: number) {
  const prefer = result.value.days
    .filter((x) => x.weekday === id)
    .sort((a, b) => b.hits.length - a.hits.length)
  choose(prefer[0].index)
}
function inspect(geo = false) {
  const d = active.value
  if (!d.hits.length) return
  emit('mark', d.hits, '对齐 ' + d.date + ' 的 ' + d.hits.length + ' 条' + name.value)
  if (geo) emit('map')
}
</script>
<template>
  <div class="week">
    <div class="cycle">
      <svg
        viewBox="-375 -370 750 740"
        role="group"
        aria-label="按周展开的三轨螺旋，选择弧段或使用下方日期滑块核对当天记录"
        @pointerleave="hover = null"
      >
        <g v-for="a in axes" :key="a.day">
          <line
            :x1="a.from[0]"
            :y1="a.from[1]"
            :x2="a.to[0]"
            :y2="a.to[1]"
            stroke="var(--book-hair)"
            stroke-dasharray="3 5"
          />
          <text :class="{ leading: selectedDay.id === a.day }" :x="a.label[0]" :y="a.label[1]">
            {{ result.summary[a.day].label }}
          </text>
        </g>
        <g fill="none">
          <g
            v-for="(day, i) in cycles"
            :key="day.date"
            :data-spiral-day="day.date"
            class="day"
            @pointerenter="hover = i"
            @click="choose(i)"
          >
            <path :d="rails[i].d" stroke="transparent" stroke-width="14" />
            <path
              v-if="day.weekday === detail.weekday"
              :d="rails[i].d"
              stroke="var(--book-tide)"
              opacity=".085"
              stroke-width="12"
            />
            <path
              v-for="k of [0, 1, 2]"
              :key="'base' + k"
              :d="rails[i].lines[k]"
              stroke="var(--book-hair)"
              opacity=".58"
              stroke-width=".95"
            />
            <template v-for="(edge, k) in day.values" :key="'value' + k">
              <path
                v-if="edge"
                :d="edge"
                :class="'channel-' + k"
                stroke="currentColor"
                :stroke-width="k === 2 ? 3.3 : 3.1"
              />
            </template>
            <path
              v-if="i === detail.index"
              :d="rails[i].d"
              stroke="var(--book-action)"
              opacity=".3"
              stroke-width="13"
            />
            <title>
              {{ day.date }}　旅游方 {{ day.counts[0] }}　渔业方 {{ day.counts[1] }}　记者版
              {{ day.counts[2] }}
            </title>
          </g>
        </g>
        <text y="-12" class="month">{{ detail.date.slice(5).replace('-', '/') }}</text>
        <text y="17" class="count">{{ detail.hits.length }} 条</text>
      </svg>
      <div class="cycle-legend">
        <span>每圈从外向内</span><b v-for="i of lanes" :key="i" :class="'channel-' + i">{{ titles[i] }}</b>
      </div>
    </div>
    <div class="read">
      <div class="story-line">
        <div class="story-switch">
          <button
            v-for="(label, k) in dateModes"
            :key="k"
            :data-year-mode="k"
            :aria-pressed="mode === k"
            @click="changeYears(k)"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div>
        <h3 v-if="result.totals[2]">
          {{ selectedDay.label }}占记者版{{ name }}的
          <b data-week-fraction>{{ percent(selectedDay.shares[2]) }}</b>
        </h3>
        <h3 v-else>这个年份范围内没有{{ name }}记录</h3>
        <p v-if="result.totals[2]" class="story-read" data-week-summary>
          {{ selectedDay.label }}共 <b>{{ selectedDay.hits.length }}</b> / {{ result.totals[2] }} 条，其中
          {{ selectedDay.lost }} 条两方都没收录。<template v-if="result.leaders.length"
            >当前{{ name }}最多的是{{ result.leaders.map((x) => x.label).join('、') }}。</template
          >
        </p>
        <p class="story-note" data-no-week-data v-if="emptySources">
          {{ emptySources }}没有符合条件的记录，不计算占比。
        </p>
      </div>
      <div class="hist">
        <div class="labels">
          <span>占比 · 100%</span>
          <span v-for="k of lanes" :class="'channel-' + k" :key="k"
            >{{ titles[k] }} <b>{{ result.totals[k] }}</b></span
          >
        </div>
        <button
          v-for="i in order"
          :key="i"
          :aria-pressed="i === selectedDay.id"
          :data-weekday="i"
          :aria-label="
            result.summary[i].label +
            '，各来源条数 ' +
            result.summary[i].counts.join('、') +
            '，选择记录最多的一天'
          "
          @click="pickWeekday(i)"
        >
          <span class="bars">
            <i
              v-for="k of lanes"
              :key="k"
              :class="'channel-' + k"
              :style="{ height: (result.summary[i].shares[k] ?? 0) * 100 + '%' }"
              :title="fonts[k] + ' ' + percent(result.summary[i].shares[k])"
            ></i>
          </span>
          <b>{{ result.summary[i].label }}</b>
          <span v-for="k of lanes" :key="k">{{ result.summary[i].counts[k] }}</span>
        </button>
      </div>
      <div>
        <div class="day-scroll">
          <button aria-label="前一天" :disabled="active.index === 0" @click="choose(active.index - 1)">
            <ArrowLeft :size="17" />
          </button>
          <input
            type="range"
            :min="0"
            :max="calendar.length - 1"
            aria-label="定位螺旋日期"
            :aria-valuetext="detail.date"
            :value="detail.index"
            @input="choose(Number(($event.target as HTMLInputElement).value))"
          />
          <button
            aria-label="后一天"
            :disabled="active.index === calendar.length - 1"
            @click="choose(active.index + 1)"
          >
            <ArrowRight :size="17" />
          </button>
        </div>
        <div class="story-line day-note" data-week-day>
          <b>{{ detail.date }}</b
          ><span v-for="k of lanes" :key="k" :class="'channel-' + k"
            >{{ titles[k] }} {{ detail.counts[k] }}</span
          >
        </div>
      </div>
      <div class="story-links">
        <button class="story-action" data-spiral-open :disabled="!active.hits.length" @click="inspect()">
          对齐当日 {{ active.hits.length }} 条{{ name }} ↘
        </button>
        <button class="story-action" data-spiral-map :disabled="!active.hits.length" @click="inspect(true)">
          高亮到地图 ↗
        </button>
      </div>
      <p class="story-note">
        从 {{ calendar[0].date.slice(5) }} 起由内向外顺时针，每圈七天，弧段角度代表当天数量，单日上限
        {{ result.limit }} 条。小柱共用 0–100% 标尺，数字为记录条数。
      </p>
      <p class="story-note">
        原始年份 0040 按 2040 解释，涉及当前 {{ result.corrected }} /
        {{ result.all }} 条。日期切换只检验本图。没有到访记录不能认定没有活动，周几也不能代替会议日期。
      </p>
    </div>
  </div>
</template>
<style scoped>
.week {
  display: grid;
  grid-template-columns: 1.08fr 1fr;
  align-items: center;
  gap: 4vw;
  margin: 4px 0 0;
  --other: #766292;
}
[data-skin='night'] .week {
  --other: #c6aeff;
}
.channel-2 {
  color: var(--tour);
}
.channel-1 {
  color: var(--other);
}
.channel-0 {
  color: var(--fish);
}
.cycle svg {
  display: block;
  margin: auto;
  width: 100%;
  max-height: 63vh;
  overflow: visible;
}
.cycle-legend,
.cycle-legend b {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 13px;
  font-size: 12px;
}
.cycle-legend b {
  gap: 6px;
}
.cycle-legend b:before {
  content: '';
  width: 16px;
  border-top: 3px solid currentColor;
}
.cycle-legend span {
  color: var(--book-muted);
}
.day {
  cursor: pointer;
}
text {
  font: 17px system-ui;
  text-anchor: middle;
  dominant-baseline: central;
  fill: var(--book-muted);
}
.leading {
  text-decoration: underline;
  fill: var(--book-action);
  font-weight: bold;
}
text.month {
  font: 600 29px var(--book-title);
  fill: var(--book-ink);
}
text.count {
  font: 17px var(--book-mono);
}
.read {
  min-width: 0;
  display: grid;
  gap: 14px;
}
.read h3 {
  font-size: clamp(23px, 2.2vw, 35px);
}
.read h3 b {
  font: 600 1.4em/1.1 Georgia;
  color: var(--book-action);
  white-space: nowrap;
}
.hist {
  display: grid;
  grid-template-columns: 106px repeat(7, 1fr);
}
.hist button,
.hist .labels {
  display: grid;
  gap: 0;
  grid-template-rows: 102px 31px repeat(3, 22px);
  justify-content: stretch;
  text-align: center;
  font: 12px var(--book-mono);
  padding: 0;
}
.hist .labels span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 13px;
}
.hist .labels span:first-child {
  font: 12px system-ui;
  color: var(--book-muted);
  grid-row: 1/3;
  align-self: end;
  padding-bottom: 8px;
}
.hist button[aria-pressed='true'],
.hist button:hover {
  background: var(--ghost);
  box-shadow: inset 0 -2px var(--book-action);
}
.bars {
  border-top: 1px dotted var(--book-hair);
  height: 100%;
  display: flex;
  align-items: end;
  justify-content: center;
  gap: 2px;
  border-bottom: 1px solid var(--book-hair);
}
.bars i {
  width: 16%;
  background: currentColor;
}
.hist button b {
  font: 600 12px system-ui;
  color: var(--book-muted);
}
.hist button[aria-pressed='true'] b {
  color: var(--book-action);
}
.day-scroll {
  display: flex;
  align-items: center;
  gap: 8px;
}
.day-scroll input {
  accent-color: var(--book-action);
  width: 100%;
}
.day-scroll button {
  padding: 6px;
}
.day-note {
  font-size: 13px;
  margin-top: 6px;
}
@media (max-width: 1070px) {
  .hist {
    grid-template-columns: 83px repeat(7, 1fr);
  }
  .hist .labels span {
    padding-right: 5px;
  }
  .read {
    gap: 10px;
  }
}
@media (max-width: 850px) {
  .week {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
  .cycle svg {
    max-height: 475px;
  }
  .read h3 {
    font-size: 24px;
  }
  .hist button,
  .hist .labels {
    font-size: 11px;
  }
  .cycle-legend {
    gap: 8px;
    flex-wrap: wrap;
  }
}
@media (max-width: 485px) {
  text {
    font-size: 25px;
  }
  .hist {
    grid-template-columns: 75px repeat(7, 1fr);
  }
  .hist button b {
    font-size: 11px;
  }
  .hist .labels span:first-child {
    font-size: 10px;
  }
  .cycle-legend b {
    font-size: 10px;
  }
  .day-note {
    font-size: 11px;
    gap: 6px;
  }
  .read h3 {
    font-size: 20px;
  }
  .read .story-switch {
    gap: 8px;
  }
  .week {
    margin-top: 18px;
  }
}
</style>
