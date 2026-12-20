<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { useInvestigation } from '../../shared/store'
import { shortName } from '../../shared/labels'
import {
  alignment,
  activityNames,
  patternName,
  rowTitles,
  includesSource,
  shortEvent,
  type Aligned,
  type Unit,
} from './alignment'
import WeekSpiral from './WeekSpiral.vue'
import { hasOrganization } from '../../shared/data'
const s = useInvestigation()
const emit = defineEmits<{ trace: []; map: []; relations: []; desk: [] }>()
const kind = computed(() => s.state.alignmentKind ?? 'stance')
const weekChart = ref<InstanceType<typeof WeekSpiral>>()
const spiral = computed(() => kind.value !== 'stance' && s.state.alignmentLayout === 'week')
const chart = computed(() => alignment(s.query, kind.value))
const codes = computed(() => new Set(s.state.highlight.filter((x) => x.kind === kind.value).map((x) => x.id)))
const hit = (r: Aligned) => codes.value.has(r.id)
const marked = computed(() => chart.value.rows.filter(hit))
const selected = computed(() => {
  const all = chart.value.rows
  const active = marked.value
  const focus = s.state.focus
  const first = s.state.highlight.find((x) => x.kind === kind.value)
  const key = s.state.recordId
  const richest = [...chart.value.periods].sort((a, b) => b.rows.length - a.rows.length)
  return (
    active.find((r) => r.record === key && r.id === first?.id) ??
    active.find((r) => r.record === key) ??
    all.find((r) => r.record === key) ??
    active[0] ??
    richest.flatMap((p) => p.rows).find((r) => r.name === focus) ??
    richest[0]?.rows[0]
  )
})
const period = computed(() => chart.value.periods[selected.value?.bin ?? 0])
const thumb = ref('')
const proportional = ref(false)
const groupHover = ref('')
const pageStart = ref<number>(),
  periodStart = ref<number>()
const periodBox = ref<HTMLElement>()
const periodWidth = ref(690)
const container = ref<HTMLDivElement>()
const width = ref(620)
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === periodBox.value) periodWidth.value = entry.contentRect.width
      if (entry.target === container.value) width.value = entry.contentRect.width
    }
  })
  if (container.value) observer.observe(container.value)
  if (periodBox.value) observer.observe(periodBox.value)
})
watch([container, periodBox], ([a, b], [oldA, oldB]) => {
  for (const target of [oldA, oldB]) if (target) observer?.unobserve(target)
  for (const target of [a, b]) if (target) observer?.observe(target)
})
onUnmounted(() => observer?.disconnect())
const batch = computed(() =>
  Math.min(38, Math.max(4, Math.floor((width.value - 62) / (width.value < 550 ? 31 : 18)))),
)
const offset = computed(
  () =>
    pageStart.value ??
    Math.floor(
      Math.max(
        0,
        period.value.rows.findIndex((r) => r.id === selected.value?.id),
      ) / batch.value,
    ) * batch.value,
)
const windowRows = computed(() => period.value.rows.slice(offset.value, offset.value + batch.value))
const pinned = computed(
  () => windowRows.value.find((r) => r.id === selected.value?.id) ?? windowRows.value[0],
)
const selectedRow = computed(() => windowRows.value.find((r) => r.id === thumb.value) ?? pinned.value)
const group = computed(() =>
  chart.value.groups.find((g) => g.key === (groupHover.value || selectedRow.value?.group)),
)
const perScreen = computed(() =>
  periodWidth.value >= 580
    ? chart.value.periods.length
    : Math.max(5, Math.floor((periodWidth.value - 58) / 36)),
)
const from = computed(
  () => periodStart.value ?? Math.floor(period.value.id / perScreen.value) * perScreen.value,
)
const until = computed(() => from.value + perScreen.value)
const pageBins = computed(() => chart.value.periods.slice(from.value, until.value))
function resetPosition() {
  pageStart.value = undefined
  periodStart.value = undefined
  thumb.value = ''
  groupHover.value = ''
}
watch([() => s.state.recordId, () => s.state.highlight, kind, batch, perScreen], resetPosition)
s.$onAction(({ name }) => {
  if (['reset', 'restore', 'rewind'].includes(name)) {
    resetPosition()
    proportional.value = false
  }
})
const hasOrg = computed(
  () => !!pinned.value && kind.value === 'stance' && hasOrganization(pinned.value.record),
)
const meaning = computed(() =>
  kind.value === 'stance'
    ? '按场次编号对齐，场内按参与关系 ID 排列。'
    : kind.value === 'trip'
      ? '按出发日分成七天一组。跨夜依据记者版末次到访推断。'
      : '按实际到访日分成七天一组。同刻按 ID 排列，不能推断先后。',
)
function switchKind(next: Unit) {
  thumb.value = ''
  s.change('收录交集 · ' + activityNames[next], {
    alignmentKind: next,
    alignmentLayout: next === 'stance' ? 'matrix' : s.state.alignmentLayout,
    ...(weekChart.value && next !== 'stance' ? { weekDate: weekChart.value.activeDate } : {}),
  })
}
function highlight(rows: Aligned[], label: string, focus = false) {
  if (!rows.length) return
  thumb.value = ''
  const first = rows[0]
  s.change(label, {
    source: 'journalist',
    alignmentKind: kind.value,
    alignmentLayout: 'matrix',
    tab: kind.value === 'stance' ? 'stance' : 'trip',
    recordId: first.record,
    search: '',
    missing: false,
    focus: focus ? first.name : null,
    highlight: rows.map((r) => ({ kind: kind.value, id: r.id })),
  })
}
function choose(r: Aligned) {
  highlight([r], '对齐 · ' + shortEvent(r), true)
}
function next(n: number) {
  const index = offset.value + n * batch.value
  if (period.value.rows[index]) {
    pageStart.value = index
    appear(undefined)
  }
}
function trace() {
  if (!pinned.value) return
  choose(pinned.value)
  emit('trace')
}
function actors() {
  if (!pinned.value) return
  const r = pinned.value
  s.change('按同一事项核查组织和委员', {
    alignmentKind: 'stance',
    actorEdge: r.id,
    source: 'journalist',
    tab: 'stance',
    search: '',
    missing: false,
    recordId: r.id,
    focus: r.name,
    highlight: [{ kind: 'stance', id: r.id }],
  })
  emit('relations')
}
function viewOnDesk() {
  if (!pinned.value) return
  choose(pinned.value)
  emit('desk')
}
function jumpMap() {
  if (!pinned.value) return
  choose(pinned.value)
  emit('map')
}
function clear() {
  s.applyFilters({
    ...s.state.filters,
    members: [],
    ...(kind.value === 'stance' ? { meeting: 0, topic: '' } : { from: '', to: '', place: '' }),
  })
}
function appear(v: Aligned | undefined) {
  thumb.value = v?.id ?? ''
  s.hover(v ? { kind: kind.value, id: v.id } : null)
}
</script>
<template>
  <section id="alignment-room" class="study alignment" aria-labelledby="align-title">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q1 · Q3 · Q4　/　三份材料</div>
        <h2 id="align-title">{{ spiral ? '每周哪一天最集中？' : '同一条记录，谁没写？' }}</h2>
      </div>
      <p v-if="spiral">
        三份材料按相同日期展开。每圈一周，同一方向是同一个星期几。点弧段查当天，或选右侧星期几定位记者版当天记录最多的一周。
      </p>
      <p v-else>
        记者版共 <b data-align-total>{{ chart.rows.length }}</b> 条{{ activityNames[kind] }}。两方都收录
        <b>{{ chart.groups[0].rows.length }}</b> 条，都未收录 <b>{{ chart.groups[3].rows.length }}</b> 条。{{
          meaning
        }}
      </p>
    </header>
    <div class="story-line">
      <div class="story-switch">
        <button
          v-for="(label, k) in activityNames"
          :key="k"
          :aria-pressed="kind === k"
          :data-align-kind="k"
          :aria-label="'对齐' + label"
          @click="switchKind(k)"
        >
          {{ label }}
        </button>
      </div>
      <div class="story-switch">
        <button
          data-layout="matrix"
          :aria-pressed="!spiral"
          @click="s.change('对齐矩阵', { alignmentLayout: 'matrix' })"
        >
          交集与对齐</button
        ><button
          data-layout="week"
          :aria-pressed="spiral"
          @click="
            s.change('每周螺旋', {
              alignmentLayout: 'week',
              alignmentKind: kind === 'stance' ? 'visit' : kind,
            })
          "
        >
          {{ kind === 'stance' ? '到访周螺旋' : '每周螺旋' }}
        </button>
      </div>
      <div v-if="!spiral" class="story-switch group-scale">
        <button data-scale="count" :aria-pressed="!proportional" @click="proportional = false">条数</button>
        <button data-scale="share" :aria-pressed="proportional" @click="proportional = true">组内占比</button>
      </div>
      <div v-if="!spiral" class="legend">
        <span v-for="p of chart.palette" :key="p.id"><i :class="'tone-' + p.id" />{{ p.label }}</span>
      </div>
    </div>
    <WeekSpiral
      ref="weekChart"
      v-if="spiral && chart.rows.length"
      :kind="kind"
      :rows="chart.rows"
      @mark="highlight"
      @map="emit('map')"
    />
    <template v-else-if="chart.rows.length">
      <div class="selection-map" :style="{ '--bins': pageBins.length }">
        <div class="upset">
          <div class="set-row minor">
            <span>收录情况</span>
            <div class="signals">
              <span v-for="s of rowTitles" :key="s">{{ s.slice(0, 2) }}</span>
            </div>
            <span>条数</span
            ><span>{{ kind === 'trip' ? '日期跨度' : kind === 'visit' ? '区域构成' : '行业标签' }}</span>
          </div>
          <button
            v-for="g of chart.groups"
            :key="g.key"
            :data-align-group="g.key"
            @pointerenter="groupHover = g.key"
            @pointerleave="groupHover = ''"
            @focus="groupHover = g.key"
            @blur="groupHover = ''"
            :disabled="!g.rows.length"
            :aria-label="g.name + ' ' + g.rows.length + ' 条' + activityNames[kind]"
            :aria-pressed="!!g.rows.length && g.rows.every(hit) && marked.length === g.rows.length"
            class="set-row"
            :class="{ hot: g.key === selectedRow?.group }"
            @click="highlight(g.rows, '对照 · ' + g.name + ' ' + g.rows.length + ' 条' + activityNames[kind])"
          >
            <b>{{ g.name }}</b>
            <span class="signals">
              <i v-for="(ok, k) of g.flags" :key="k" :class="{ on: ok }" />
              <u :style="{ left: (g.flags[0] ? 16.667 : g.flags[1] ? 50 : 83.333) + '%' }" />
            </span>
            <strong>{{ g.rows.length }}</strong>
            <span class="measure" :title="g.bands.map((b) => b.label + ' ' + b.count).join('，')"
              ><i
                v-for="part of g.bands"
                :key="part.id"
                :class="'tone-' + part.id"
                :style="{
                  width:
                    (part.count / (proportional ? Math.max(1, g.rows.length) : chart.largest)) * 100 + '%',
                }"
            /></span>
          </button>
        </div>
        <div class="periods" ref="periodBox">
          <div v-if="perScreen < chart.periods.length" class="pager bin-pages">
            <button aria-label="更早的时段" :disabled="!from" @click="periodStart = from - perScreen">
              <ArrowLeft :size="16" />
            </button>
            <span
              >{{ kind === 'stance' ? '场次' : '周起' }} {{ pageBins[0].short }} –
              {{ pageBins.at(-1)!.short }}　{{ Math.floor(from / perScreen) + 1 }} /
              {{ Math.ceil(chart.periods.length / perScreen) }}</span
            >
            <button
              aria-label="更晚的时段"
              :disabled="until >= chart.periods.length"
              @click="periodStart = until"
            >
              <ArrowRight :size="16" />
            </button>
          </div>
          <div class="bin-row minor">
            <span class="index">{{ kind === 'stance' ? '场次' : '周起' }}</span
            ><button
              v-for="p of pageBins"
              :key="p.id"
              :data-bin="p.id"
              :disabled="!p.rows.length"
              :title="p.title + ' · ' + p.rows.length + ' 条'"
              :aria-pressed="period.id === p.id"
              @click="highlight(p.rows, '对齐 · ' + p.title)"
            >
              {{ p.short }}
            </button>
          </div>
          <div
            v-for="g of chart.groups"
            :key="g.key"
            class="bin-row"
            :class="{ hot: g.key === selectedRow?.group }"
          >
            <span class="index">{{ g.name }}</span>
            <button
              v-for="bin of g.bins.slice(from, until)"
              :key="bin.id"
              :data-cross-cell="g.key + '-' + bin.id"
              :aria-label="bin.title + '，' + g.name + ' ' + bin.rows.length + ' 条'"
              :title="bin.title + ' · ' + g.name + ' ' + bin.rows.length + ' 条'"
              :class="{ spot: bin.id === period.id, emphasis: bin.rows.some(hit) }"
              :disabled="!bin.rows.length"
              @click="highlight(bin.rows, bin.title + ' · ' + g.name)"
            >
              <i
                v-if="bin.rows.length"
                :style="{ '--size': Math.sqrt(bin.rows.length / chart.peak) * 94 + '%' }"
              ></i>
              <b v-if="bin.rows.length">{{ bin.rows.length }}</b>
              <span v-else>·</span>
            </button>
          </div>
        </div>
      </div>
      <div v-if="group" class="bands-readout" data-band-count>
        <b>{{ group.name }} · {{ group.rows.length }} 条</b
        ><span v-for="band of group.bands" :key="band.id"
          >{{ band.label }} {{ band.count
          }}{{
            proportional && group.rows.length
              ? '（' + ((100 * band.count) / group.rows.length).toFixed(1) + '%）'
              : ''
          }}</span
        >
      </div>
      <p class="story-note hint-line">
        实心点表示收录。横条按{{
          proportional ? '每组的构成百分比' : '各组条数'
        }}，圆面积按该时段条数。点一组或一个圆，在记者版高亮。
      </p>
    </template>
    <div v-else class="story-empty">
      所选范围没有{{ activityNames[kind] }}记录。<button class="story-action" @click="clear">放宽筛选</button
      ><button v-if="s.state.lock && kind !== 'stance'" class="story-action" @click="s.toggleLock()">
        解除行程锁定
      </button>
    </div>
    <div v-if="!spiral" class="story-columns aligned">
      <div v-if="selected" ref="container" class="reader">
        <div class="story-line">
          <h3>
            {{ period.title }}　<small>共 {{ period.rows.length }} 条</small>
          </h3>
          <div class="pager">
            <button aria-label="前一组事件" :disabled="!offset" @click="next(-1)">
              <ArrowLeft :size="16" />
            </button>
            <span>{{ offset + 1 }}–{{ offset + windowRows.length }}</span>
            <button aria-label="后一组事件" :disabled="offset + batch >= period.rows.length" @click="next(1)">
              <ArrowRight :size="16" />
            </button>
          </div>
        </div>
        <div class="film" @pointerleave="appear(undefined)">
          <div class="track-names">
            <span>序号</span><span v-for="r of rowTitles" :key="r">{{ r }}</span>
          </div>
          <button
            v-for="(r, i) of windowRows"
            :key="r.id"
            class="frame"
            :data-event-id="r.id"
            :title="shortEvent(r)"
            :aria-label="shortEvent(r) + '，' + patternName[r.group]"
            :aria-pressed="r.id === selected?.id"
            :class="{ picked: hit(r), peeking: thumb === r.id }"
            @focus="appear(r)"
            @blur="appear(undefined)"
            @pointerenter="appear(r)"
            @click="choose(r)"
          >
            <small>{{ offset + i + 1 }}</small>
            <span v-for="(on, k) of includesSource(r.group)" :key="k"
              ><i :class="[on ? 'tone-' + r.category : 'off']"></i
            ></span>
          </button>
        </div>
        <p class="story-note">
          一列一个 ID，实心为收录，空心为未收录。{{
            marked.length
              ? '本页选中 ' + windowRows.filter(hit).length + ' 条，全部时段共选 ' + marked.length + ' 条。'
              : '点一列核对详情。'
          }}
        </p>
      </div>
      <div v-if="selectedRow" class="event-copy" data-event-copy>
        <p class="story-note">
          {{ thumb && thumb !== selected?.id ? '临时预览' : hit(selectedRow) ? '已定位' : '预览' }}　{{
            selectedRow.stamp
          }}　{{ patternName[selectedRow.group] }}
        </p>
        <h3>{{ shortName(selectedRow.name) }}　{{ selectedRow.title }}</h3>
        <p class="story-note">{{ selectedRow.info }}</p>
        <p v-if="kind === 'stance'" class="story-quote" lang="en">{{ selectedRow.quote || '缺少理由' }}</p>
        <code>{{ selectedRow.id }}</code>
        <div class="story-links">
          <button class="story-action" @click="viewOnDesk" data-align-desk>工作台对照 ↑</button>
          <button class="story-action" @click="trace" data-align-trace>查记者版原始记录 ↘</button
          ><button v-if="kind !== 'stance'" class="story-action" @click="jumpMap">去地图核查 ↗</button
          ><button class="story-action" v-else-if="hasOrg" data-align-actors @click="actors">
            查看同项组织 ↘
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.alignment {
  --ch-3: #8771a1;
  --ch-4: #95a7a0;
  --ch-5: #bd9b48;
}
.tone-tourism,
.tone-day {
  background: var(--tour);
}
.tone-fishing,
.tone-overnight {
  background: var(--fish);
}
.tone-government {
  background: var(--book-ink);
}
.tone-connector,
.tone-mixed {
  background: var(--ch-3);
}
.tone-unlabelled,
.tone-other {
  background: var(--ch-4);
}
.tone-commercial {
  background: var(--ch-5);
}
.legend,
.legend span,
.pager {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--book-muted);
  font-size: 12px;
}
.legend {
  gap: 16px;
  flex-wrap: wrap;
}
.legend i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.selection-map {
  display: grid;
  grid-template-columns: 39% 1fr;
  column-gap: 3.3%;
  margin: 14px 0 9px;
  --row: clamp(52px, 6.3vh, 72px);
}
.set-row,
.bin-row {
  display: grid;
  align-items: center;
  gap: 16px;
  min-height: var(--row);
  text-align: left;
}
.set-row {
  grid-template-columns: 73px 108px 58px minmax(0, 1fr);
  width: 100%;
}
.signals {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: center;
  justify-items: center;
  position: relative;
}
.set-row strong {
  font: 600 clamp(20px, 1.75vw, 29px) Georgia;
  text-align: right;
}
.set-row span:nth-child(3) {
  text-align: right;
}
.measure {
  height: 15px;
  display: flex;
}
.measure i {
  height: 100%;
}
.signals i {
  width: 12px;
  height: 12px;
  background: var(--book-bg);
  border: 1px solid var(--book-hair);
  border-radius: 50%;
  z-index: 1;
}
.signals i.on,
.signals u {
  background: currentColor;
  border-color: currentColor;
}
.signals u {
  position: absolute;
  right: 16.667%;
  height: 1px;
}
.hot .signals,
.hot strong,
.hot > b,
.set-row:hover,
.set-row[aria-pressed='true'] {
  color: var(--book-action);
}
.set-row[aria-pressed='true'],
.set-row:hover {
  background: var(--ghost);
}
.bin-row {
  grid-template-columns: repeat(var(--bins), minmax(0, 1fr));
  gap: 0;
  text-align: center;
}
.index {
  display: none;
}
.bin-row button {
  position: relative;
  font: 12px var(--book-mono);
  height: 100%;
}
.bin-row button i {
  position: absolute;
  width: var(--size);
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--book-tide);
  opacity: 0.24;
}
.bin-row button b {
  position: relative;
  font-weight: 500;
}
.bin-row button.spot {
  background: var(--ghost);
}
.bin-row button:hover,
.bin-row button.emphasis,
.bin-row.minor button[aria-pressed='true'] {
  color: var(--book-action);
}
.bin-row button.emphasis i,
.bin-row button:hover i {
  opacity: 0.23;
  background: var(--book-action);
}
.bin-row button.emphasis b,
.bin-row button:hover b {
  font-weight: bold;
}
.minor {
  min-height: 30px;
  color: var(--book-muted);
  font-size: 12px;
}
.bin-row.minor button {
  font-size: 11px;
}
.aligned {
  margin-top: 22px;
}
.pager button {
  padding: 6px;
}
.film {
  display: flex;
  align-items: flex-start;
  margin: 12px 0 8px;
}
.track-names {
  width: 62px;
  font-size: 12px;
  color: var(--book-muted);
  flex: none;
}
.frame,
.track-names {
  display: grid;
  grid-template-rows: 25px repeat(3, 31px);
  gap: 0;
  align-items: center;
}
.frame {
  flex: 1 0 0;
  max-width: 43px;
  text-align: center;
  justify-content: stretch;
}
.frame span {
  display: grid;
  place-items: center;
}
.frame small {
  font-size: 10px;
  font-family: var(--book-mono);
}
.frame i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  display: block;
}
.frame i.off {
  background: none;
  border: 1px solid var(--book-hair);
}
.frame[aria-pressed='true'],
.frame.picked {
  background: var(--ghost);
}
.frame[aria-pressed='true'],
.frame.peeking {
  box-shadow: inset 0 -2px var(--book-action);
  color: var(--book-action);
}
.event-copy {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.event-copy .story-quote {
  font-size: clamp(15px, 1.36vw, 23px);
}
.event-copy h3 {
  overflow-wrap: anywhere;
}
@media (max-width: 1150px) {
  .selection-map {
    grid-template-columns: 42% 1fr;
    column-gap: 2.5%;
  }
  .set-row {
    grid-template-columns: 64px 88px 45px 1fr;
    gap: 9px;
  }
  .bin-row button {
    font-size: 11px;
  }
  .bin-row.minor button {
    font-size: 9px;
  }
}
@media (max-width: 980px) {
  .selection-map {
    grid-template-columns: 1fr;
    --row: 46px;
  }
  .index {
    display: block;
    text-align: left;
    font-size: 11px;
  }
  .bin-row {
    grid-template-columns: 64px repeat(var(--bins), minmax(0, 1fr));
  }
  .bin-row button i {
    max-width: 39px;
  }
  .periods {
    margin-top: 18px;
  }
  .track-names {
    width: 54px;
  }
  .legend {
    gap: 11px;
  }
}
@media (max-width: 760px) {
  .bin-row button {
    font-size: 10px;
  }
  .bin-row.minor button {
    writing-mode: vertical-rl;
    height: 47px;
    font-size: 10px;
  }
  .bin-row {
    grid-template-columns: 44px repeat(var(--bins), minmax(0, 1fr));
  }
  .set-row {
    grid-template-columns: 60px 85px 41px 1fr;
  }
  .minor span {
    font-size: 11px;
  }
  .frame i {
    width: 10px;
    height: 10px;
  }
  .frame small {
    font-size: 9px;
  }
  .index {
    max-width: 25px;
  }
}
.group-scale {
  gap: 14px;
}
.bands-readout {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 17px;
  font-size: 12px;
  margin: 5px 0;
}
.bands-readout b {
  color: var(--book-action);
}
.bin-pages {
  justify-content: space-between;
  margin: 4px 0;
}
.periods {
  min-width: 0;
}
@media (min-width: 981px) and (max-width: 1180px) {
  .bin-pages {
    position: relative;
    top: -3px;
    height: 22px;
    margin: 0;
  }
  .periods .bin-row.minor {
    height: 25px;
    min-height: 25px;
  }
}
@media (max-width: 760px) {
  .periods .bin-row.minor button {
    writing-mode: horizontal-tb;
    font-size: 10px;
    height: 32px;
  }
  .frame i {
    width: 13px;
    height: 13px;
  }
}
@media (min-width: 981px) and (max-height: 820px) {
  #alignment-room {
    padding-block: 18px;
  }
  .alignment .story-head {
    margin-bottom: 10px;
  }
  .alignment .story-head h2 {
    font-size: 35px;
  }
  .selection-map {
    --row: 43px;
    margin: 4px 0 2px;
  }
  .aligned {
    margin-top: 12px;
  }
  .film {
    margin: 6px 0;
  }
  .frame,
  .track-names {
    grid-template-rows: 19px repeat(3, 26px);
  }
}
</style>
