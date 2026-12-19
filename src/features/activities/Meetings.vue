<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ChevronRight, Info, CalendarDays } from '@lucide/vue'
import { db, getEvidence } from '../../shared/data'
import { signed, sourceName, sectorName, topicName, shortName } from '../../shared/labels'
import { multiverse, score } from '../../shared/analytics'
import { dateLabel, fmt, useAtlas, type Edition } from './atlas'
import type { MeetingCell } from './model'
import TimeComparison from './TimeComparison.vue'
const a = useAtlas()
const props = defineProps<{ edition: Edition }>()
type MatrixMode = 'counts' | 'dots' | 'score'
const chosen = ref<MatrixMode | null>(null)
const display = computed(() => chosen.value ?? 'dots')
const matrixOptions = [
  ['counts', '讨论与计划'],
  ['dots', '参与点阵'],
  ['score', '评分状态'],
] as const
const preview = ref<MeetingCell>()
const selected = computed(() => a.activeCell?.records.find((r) => r.stance_id === a.state.recordId))
const cellInfo = computed(() => preview.value ?? a.activeCell)
const peak = computed(() =>
  Math.max(1, ...a.board.rows.flatMap((r) => r.cells.flatMap((c) => [c.discussions, c.plans]))),
)
const detail = ref<HTMLElement>()
const focused = computed(() => a.people.find((p) => p.name === a.focus))
const oneInstant = computed(() =>
  a.travel.journeys.filter((j) => j.trip.person_id === a.focus && j.groups.length === 1),
)
function checkSingle() {
  const ids = oneInstant.value.map((j) => j.trip.trip_id)
  a.show('map')
  a.list(shortName(a.focus!) + ' · 单一时刻', ids, true)
}
function describe(cell: MeetingCell) {
  if (!cell.records.length) return '无可见记录'
  return (
    '讨论 ' +
    cell.discussions +
    ' · 计划 ' +
    cell.plans +
    '（' +
    cell.distinctPlans +
    ' 项） · 未评分 ' +
    cell.unscored +
    ' · 零分 ' +
    cell.zero
  )
}
function counts(n: number, primary: boolean) {
  if (!n) return {}
  const amount = 0.1 + 0.9 * Math.sqrt(n / peak.value)
  return {
    backgroundColor:
      'color-mix(in srgb, var(--heat-' +
      (primary ? 'disc' : 'plan') +
      ') ' +
      100 * amount +
      '%,var(--oa-panel))',
    color: amount > (props.edition === 'paper' ? 0.68 : 0.51) ? 'var(--heat-ink)' : 'var(--oa-ink)',
  }
}
function cellHover(c: MeetingCell) {
  preview.value = c
  if (c.records.length) a.hover('member', c.name)
}
function endHover() {
  preview.value = undefined
  a.clearHover()
}
const overall = computed(() => (a.state.missing ? multiverse(a.board.records) : a.store.robustness))
const scores = computed(() =>
  ['record', 'meeting'].map((k) => {
    const weighting = k as 'record' | 'meeting'
    return { weighting, gap: score(a.board.records, { ...a.store.options, weighting }).gap }
  }),
)
const extent = computed(() => Math.max(0.1, ...scores.value.map((r) => Math.abs(r.gap ?? 0))))
const direction = computed(() => {
  const m = overall.value
  if (!m.comparable) return '当前样本没有可比较的口径。'
  if (m.positive && m.negative) return '分差方向随口径改变。'
  if (!m.positive && !m.negative) return '可比口径下两行业均分相同。'
  return '可比口径中，' + (m.positive ? '旅游' : '渔业') + '评分' + (m.zero ? '较高或相等。' : '较高。')
})
const sectors = computed(() =>
  (['tourism', 'fishing', 'mixed', 'unlabelled'] as const).map((key, i) => ({
    key,
    name: sectorName[key],
    color: ['var(--oa-old)', 'var(--oa-extra)', 'var(--zone-connector)', 'var(--oa-line)'][i],
    count: a.board.records.filter((r) => r.sector === key).length,
  })),
)
function checkDate(d: string) {
  a.store.brushTime([d + ' 00:00:00', d + ' 23:59:59'])
  a.show('map')
}
function select(c: MeetingCell) {
  a.openCell(c)
  endHover()
}
watch(
  () => a.activeCell?.no,
  () => {
    detail.value?.scrollTo({ top: 0 })
    if (a.activeCell && detail.value && detail.value.getBoundingClientRect().top > window.innerHeight - 160)
      detail.value?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="oa-surface assembly">
    <TimeComparison>
      <template #tools>
        <div class="meeting-tools">
          <h3>会议参与 <small>按场次排列</small></h3>
          <div class="view-switch">
            <button
              v-for="[key, label] of matrixOptions"
              :key="key"
              :aria-pressed="display === key"
              @click="chosen = key"
            >
              {{ label }}
            </button>
          </div>
          <div class="oa-line board-info">
            <div data-testid="meeting-summary">
              <b>{{ a.board.discussions }}</b> 条讨论参与　<b>{{ a.board.plans }}</b> 条计划参与　涉及
              <b>{{ a.board.distinctPlans }}</b> 项计划
            </div>
            <span v-if="display === 'counts'"><i />上格讨论 <i class="plans" />下格计划</span>
            <span v-else-if="display === 'dots'"
              ><i class="dotkey" />讨论<i class="plans" />计划 · 每枚一条</span
            >
            <span v-else><i />非零分 <i class="zero" />零分 <i class="absent" />未评分</span>
          </div>
        </div>
      </template>
      <template #default="{ rows, hot }">
        <span class="swipe-hint">左右滑动查看 16 场会议　↔</span>
        <div class="board-scroll" aria-label="16 场会议的参与记录" role="region" tabindex="0">
          <div class="board" :class="{ dotted: display === 'dots' }">
            <div class="labels mrow">
              <span>委员</span>
              <span
                v-for="m in db.meetings"
                :key="m.meeting_no"
                :class="{ known: a.board.dates[m.meeting_no] }"
                :title="a.board.dates[m.meeting_no] || '仅有场次序号'"
                >{{ String(m.meeting_no).padStart(2, '0') }}</span
              >
              <span class="mobile-total">参与</span>
            </div>
            <div
              class="mrow"
              v-for="r in rows"
              :key="r.name"
              :class="{
                focus: hot === r.name,
                related: a.marked('member', r.name),
              }"
            >
              <button
                class="mname"
                :title="
                  r.name +
                  ' · ' +
                  r.discussions +
                  ' 条讨论 · ' +
                  r.plans +
                  ' 条计划 · ' +
                  r.distinctPlans +
                  ' 项计划'
                "
                @click="a.selectPerson(r.name)"
                @pointerenter="a.hover('member', r.name)"
                @pointerleave="endHover()"
              >
                {{ shortName(r.name) }}
              </button>
              <button
                v-for="c in r.cells"
                :key="c.no"
                :data-meeting-cell="r.name + '|' + c.no"
                :class="[
                  'tile',
                  {
                    blank: !c.records.length,
                    marked: c.records.some((s) => a.marked('stance', s.stance_id)),
                    known: a.board.dates[c.no],
                  },
                ]"
                :aria-pressed="a.activeCell?.no === c.no && a.activeCell.name === c.name"
                :aria-label="c.name + ' 第 ' + c.no + ' 场 · ' + describe(c)"
                :aria-disabled="!c.records.length"
                @pointerenter="cellHover(c)"
                @pointerleave="endHover"
                @focus="cellHover(c)"
                @blur="endHover"
                @click="select(c)"
              >
                <template v-if="!c.records.length">{{ display === 'dots' ? '·' : '–' }}</template>
                <svg v-else-if="display === 'dots'" class="glyph" viewBox="0 0 32 32" aria-hidden="true">
                  <g
                    v-for="(r, i) in c.records"
                    :key="r.stance_id"
                    :data-event-dot="r.stance_id"
                    :transform="'translate(' + (4 + (i % 4) * 8) + ' ' + (28 - Math.floor(i / 4) * 8) + ')'"
                  >
                    <circle v-if="r.item_kind === 'discussion'" r="3.25" fill="var(--heat-disc)" />
                    <rect v-else x="-3" y="-3" width="6" height="6" rx=".5" fill="var(--heat-plan)" />
                  </g>
                </svg>
                <template v-else-if="display === 'score'">
                  <b v-if="c.records.length - c.zero - c.unscored" class="rated">{{
                    c.records.length - c.zero - c.unscored
                  }}</b>
                  <b v-if="c.zero" class="zero">{{ c.zero }}</b>
                  <b v-if="c.unscored" class="absent">{{ c.unscored }}</b>
                </template>
                <template v-else>
                  <b :style="counts(c.discussions, true)">{{ c.discussions || '' }}</b>
                  <b :style="counts(c.plans, false)">{{ c.plans || '' }}</b>
                </template>
              </button>
              <strong class="mobile-total">{{ r.stances }}</strong>
            </div>
          </div>
        </div>
      </template>
      <template #readout
        ><div>
          <div class="micro" v-if="cellInfo">
            <b>{{ shortName(cellInfo.name) }} · 第 {{ cellInfo.no }} 场</b>　{{ describe(cellInfo) }}
          </div>
          <div class="micro" v-else>
            <Info />点格子查看证据。{{
              display === 'dots' ? '淡点' : '短横'
            }}表示无可见记录，不能据此断定缺席。
          </div>
          <div class="date-note oa-hint">
            <CalendarDays />
            <template v-if="Object.keys(a.board.dates).length"
              >有日期的场次
              <button
                class="oa-link"
                v-for="(d, n) in a.board.dates"
                :key="n"
                :title="'去地图高亮 ' + d + ' 的到访'"
                @click="checkDate(d)"
              >
                #{{ n }} · {{ dateLabel(d) }}<ChevronRight />
              </button>
              同日到访仅供核查。
            </template>
            <template v-else>当前来源无可见的会议日期，按场次序号对照。</template>
          </div>
        </div></template
      >
    </TimeComparison>
    <aside
      class="board-side oa-scroll"
      :class="{ reading: a.activeCell && selected, single: focused && !selected }"
      ref="detail"
    >
      <div v-if="a.activeCell && selected" data-testid="meeting-evidence" class="evidence-box">
        <div class="oa-line">
          <button class="oa-link" @click="a.closeCell()"><ArrowLeft />整体判断</button
          ><span class="oa-key">第 {{ a.activeCell.no }} 场</span>
        </div>
        <h2>{{ a.activeCell.name }}</h2>
        <div class="oa-hint">{{ describe(a.activeCell) }}</div>
        <div class="quote">
          <span
            >{{ topicName[selected.topic_id] }} · {{ selected.item_kind === 'plan' ? '计划' : '讨论' }} ·
            {{ sectorName[selected.sector] }}</span
          >
          <p lang="en">{{ selected.reason || '这条记录未提供理由。' }}</p>
          <details :key="selected.stance_id">
            <summary>证据 ID 与议案</summary>
            <code>{{ selected.stance_id }}</code
            >{{ getEvidence('item', selected.item_id)?.title }}
          </details>
        </div>
        <div class="read-sequence oa-scroll">
          <button
            class="stance"
            v-for="r in a.activeCell.records"
            :key="r.stance_id"
            :aria-pressed="selected.stance_id === r.stance_id"
            @pointerenter="a.hover('stance', r.stance_id)"
            @pointerleave="a.clearHover()"
            @click="a.openCell(a.activeCell, r.stance_id)"
          >
            <span>{{ r.item_kind === 'plan' ? '计划' : '讨论' }}</span
            >{{ topicName[r.topic_id] }}<b>{{ r.sentiment === null ? '未评分' : signed(r.sentiment, 2) }}</b>
          </button>
        </div>
      </div>
      <template v-else-if="focused">
        <div class="oa-line">
          <button class="oa-link" @click="a.selectPerson(focused.name)"><ArrowLeft />整体判断</button
          ><span class="oa-key">{{ a.state.missing ? '新增记录' : sourceName[a.state.source] }}</span>
        </div>
        <h2>{{ focused.name }}</h2>
        <div class="individual">
          <div>
            <span>会议参与</span><b>{{ focused.stances }} 条</b>
          </div>
          <div>
            <span>讨论 / 计划参与</span><b>{{ focused.discussions }} / {{ focused.plans }} 条</b>
          </div>
          <div>
            <span>涉及不同计划</span><b>{{ focused.distinctPlans }} 项</b>
          </div>
          <div>
            <span>行程 / 到访</span><b>{{ focused.trips }} 次 / {{ focused.visits }} 条</b>
          </div>
          <div v-if="focused.coveredMinutes !== null">
            <span>推断覆盖</span><b>{{ fmt(focused.coveredMinutes) }} 分钟</b>
          </div>
          <div v-if="focused.observedMinutes !== null">
            <span>首末观测</span><b>{{ fmt(focused.observedMinutes) }} 分钟</b>
          </div>
        </div>
        <div class="take" v-if="focused.trips">
          <b>{{ focused.trips }} 次行程中有 {{ oneInstant.length }} 次只见一个时刻</b>
          <p>单一时刻的首末观测跨度为零，实际活动时长未知。</p>
          <button v-if="oneInstant.length" class="oa-link" @click="checkSingle">
            去地图核查这些行程 <ChevronRight />
          </button>
        </div>
        <p class="oa-hint" v-else>当前范围没有该委员的行程记录。</p>
      </template>
      <template v-else>
        <div class="oa-line">
          <h2>{{ a.store.filterCount || a.state.missing ? '当前范围的分差' : '整体有偏向吗？' }}</h2>
          <span class="oa-key">{{ a.state.missing ? '新增记录' : sourceName[a.state.source] }}</span>
        </div>
        <div class="sectors">
          <h3>参与记录的行业标签</h3>
          <div class="band">
            <i
              v-for="s in sectors"
              :key="s.key"
              :style="{ background: s.color, width: (100 * s.count) / (a.board.records.length || 1) + '%' }"
            ></i>
          </div>
          <div class="labels-sector">
            <span v-for="s in sectors" :key="s.key"
              ><i :style="{ background: s.color }" />{{ s.name }} <b>{{ s.count }}</b></span
            >
          </div>
        </div>
        <div class="scores-box">
          <h3>旅游均分 − 渔业均分</h3>
          <button
            v-for="s in scores"
            :key="s.weighting"
            :aria-label="s.weighting === 'record' ? '逐条等权' : '按人场合并'"
            :aria-pressed="a.state.weighting === s.weighting"
            @click="
              a.store.change(s.weighting === 'record' ? '逐条等权' : '按人场合并', { weighting: s.weighting })
            "
          >
            <span>{{ s.weighting === 'record' ? '逐条等权' : '按人场合并' }}</span>
            <span class="rule"
              ><i
                v-if="s.gap !== null"
                :style="{
                  width: (48 * Math.abs(s.gap)) / extent + '%',
                  left: 50 + (48 * Math.min(0, s.gap)) / extent + '%',
                  background: s.gap < 0 ? 'var(--oa-extra)' : 'var(--oa-old)',
                }"
            /></span>
            <b>{{ signed(s.gap) }}</b>
          </button>
          <small v-if="a.state.excludeHousing || a.state.seafood === 'both' || a.state.memberEqual">{{
            [
              a.state.excludeHousing ? '排除住房' : '',
              a.state.seafood === 'both' ? '海鲜节计入两边' : '',
              a.state.memberEqual ? '委员等权' : '',
            ]
              .filter(Boolean)
              .join(' · ')
          }}</small>
        </div>
        <div class="take">
          <b>{{ direction }}</b>
          <p>
            16 种口径中，旅游较高 {{ overall.positive }} 种，渔业较高 {{ overall.negative }} 种<span
              v-if="overall.zero"
              >，相等 {{ overall.zero }} 种</span
            ><span v-if="overall.comparable < 16">，不可比 {{ 16 - overall.comparable }} 种</span>。
          </p>
          <p>
            {{
              a.scope.source === 'journalist' && !a.state.missing
                ? '活动量反映参与程度，无法直接推断政策偏袒。'
                : '当前只覆盖部分记录，请回到记者版核对整体。'
            }}
          </p>
        </div>
      </template>
    </aside>
  </div>
</template>
<style scoped>
.board-info i.dotkey {
  border-radius: 50%;
}
.dotted .tile {
  align-items: center;
  justify-content: center;
  background: transparent;
}

.dotted .tile:hover,
.dotted .tile[aria-pressed='true'] {
  background: var(--oa-soft);
}
.dotted .tile .glyph {
  display: block;
  width: 100%;
  height: 100%;
  max-width: 34px;
  padding: 2px;
}
.dotted .tile.blank {
  opacity: 0.56;
}
.assembly {
  --heat-plan: var(--zone-commercial);
}
:global(.oa[data-skin='night'] .assembly) {
  --heat-plan: #ffc074;
}
:global(.oa .oa-meetings .scores-box button[aria-pressed='true']) {
  box-shadow: inset 2px 0 var(--oa-accent-fill);
}
:global(.oa .oa-meetings .take b) {
  font: 650 16px/1.5 var(--oa-display);
  color: var(--oa-ink);
}
.assembly {
  min-width: 0;
}
.meeting-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 20px;
}
.meeting-tools .board-info {
  margin-left: auto;
  gap: 22px;
}
.view-switch {
  display: flex;
  background: var(--oa-soft);
  border-radius: 7px;
  padding: 3px;
}
.view-switch button {
  font-size: 12px;
  line-height: 1.5;
  color: var(--oa-muted);
  padding: 4px 10px;
  border-radius: 5px;
}
.view-switch button[aria-pressed='true'] {
  background: var(--oa-panel);
  color: var(--oa-pine);
  font-weight: 650;
  box-shadow: 0 1px 4px #1a414614;
}
.board-info {
  color: var(--oa-muted);
  font-size: 12px;
}
.board-info b {
  font-size: 16px;
  color: var(--oa-ink);
}
.board-info span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.board-info i,
.labels-sector i {
  background: var(--heat-disc);
  border-radius: 2px;
  width: 10px;
  height: 10px;
  display: inline-block;
  margin-left: 6px;
}
.board-info .plans {
  background: var(--heat-plan);
}
.board-scroll {
  width: max(46%, 514px);
  overflow-x: auto;
  scrollbar-width: thin;
}
.board {
  min-width: 490px;
  padding: 0 3px;
}
.mrow {
  display: grid;
  height: var(--seat);
  grid-template-columns: clamp(55px, 5vw, 81px) repeat(16, minmax(0, 1fr));
  gap: clamp(3px, 0.4vw, 7px);
  font-size: 12px;
  align-items: center;
  padding: 2.5px 0;
  border-radius: 5px;
}
.labels {
  color: var(--oa-muted);
  font-size: 11px;
  text-align: center;
  margin-bottom: 0;
  height: var(--axis);
}
.labels span:first-child {
  text-align: left;
  padding-left: 5px;
}
.labels .known {
  color: var(--oa-accent);
  font-weight: 650;
  background: var(--oa-accent-soft);
  border-radius: 4px;
}
.mrow strong {
  text-align: center;
}
.mobile-total {
  display: none;
}
.mrow.focus {
  color: var(--oa-accent);
}
.mrow.focus .mname {
  font-weight: 750;
}
.dotted .mrow.focus :is(circle, rect) {
  fill: var(--oa-accent);
}
.dotted .mrow.focus rect {
  fill: none;
  stroke: var(--oa-accent);
  stroke-width: 1.4;
}
.dotted .tile.known.blank {
  background: none;
  color: var(--oa-accent);
}
.mrow.related .mname {
  color: var(--oa-blue);
  background: var(--oa-blue-soft);
}
.mname {
  font-weight: 570;
  justify-content: flex-start;
  min-height: 32px;
  padding-left: 5px;
  border-radius: 4px;
}
.tile {
  display: flex;
  flex-flow: column;
  align-items: stretch;
  justify-content: stretch;
  gap: 1px;
  font-size: 11px;
  height: clamp(31px, 3.95vh, 47px);
  line-height: 1;
  border-radius: 4px;
  overflow: hidden;
  background: var(--oa-soft);
}
.tile b {
  display: grid;
  place-items: center;
  flex: 1;
  font-weight: 600;
}
.tile.blank {
  cursor: default;
  justify-content: center;
  align-items: center;
  color: var(--oa-faint);
}
.tile.known.blank {
  background: var(--oa-accent-soft);
}
.tile:hover:not(.blank),
.tile.marked {
  outline: 1.5px solid var(--oa-blue);
  outline-offset: 1px;
}
.tile[aria-pressed='true'] {
  outline: 2px solid var(--oa-accent);
  outline-offset: 1px;
}
.tile .rated {
  background: var(--heat-disc);
  color: var(--heat-ink);
}
.tile .zero,
.board-info i.zero {
  background: var(--oa-panel);
  color: var(--oa-muted);
  border: 1px solid var(--oa-faint);
  border-radius: 4px;
}
.tile .absent,
.board-info i.absent {
  background: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--oa-accent) 25%, var(--oa-panel)) 0 2px,
    var(--oa-accent-soft) 2px 5px
  );
  color: var(--oa-accent);
}
.micro,
.date-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  min-height: 20px;
  gap: 6px;
  font-size: 12px;
  color: var(--oa-muted);
}
.micro svg,
.date-note svg {
  width: 14px;
  height: 14px;
}
.date-note {
  font-size: 11px;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--oa-line);
}
.date-note .oa-link {
  font-size: 11px;
}
.board-side {
  display: flex;
  flex-flow: column;
  justify-content: space-between;
  gap: 14px;
  border-left: 1px solid var(--oa-line);
  flex-flow: row;
  align-items: start;
  height: auto;
  border: 0;
  margin: clamp(21px, 4vh, 56px) 0 24px;
  gap: 4%;
  overflow: visible;
  padding: 0;
}
.board-side > div {
  flex: 1;
  min-width: 0;
}
.board-side > .oa-line {
  flex: 0 0 15%;
  display: block;
}
.board-side > .oa-line .oa-key {
  display: inline-block;
  margin-top: 10px;
}
.board-side .oa-line h2 {
  font: 600 24px var(--oa-display);
  margin-bottom: 5px;
}
.read-sequence {
  max-height: 190px;
}
.board-side .evidence-box {
  display: grid;
  grid-template-columns: 20% 1fr 31%;
  gap: 4px 4%;
  align-items: start;
}
.evidence-box .quote {
  grid-column: 2;
  grid-row: 1 / span 3;
  margin: 0;
}
.evidence-box .read-sequence {
  grid-column: 3;
  grid-row: 1 / span 3;
}
.evidence-box > .oa-line,
.evidence-box > h2,
.evidence-box > .oa-hint {
  grid-column: 1;
}
.board-side.single > h2 {
  font: 560 29px var(--oa-display);
}
.board-side.single > div.individual {
  flex: 1.7;
  min-width: 210px;
}
.board-side.single > .take,
.board-side.single > p {
  flex: 1.25;
}
.board-side > .scores-box {
  min-width: 229px;
}
.board-side > .oa-line h2 {
  font-size: clamp(18px, 1.6vw, 27px);
}
.oa-meetings .date-note {
  border: none;
  padding-top: 2px;
}
.board-side .band {
  height: 10px;
  border-radius: 1px;
}
.board-side > .take {
  margin: 0;
  max-width: 29em;
}
.board-side h3 {
  font-size: 13px;
}
.band {
  display: flex;
  border-radius: 5px;
  overflow: hidden;
  height: 17px;
  margin: 10px 0 6px;
  background: var(--oa-soft);
}
.band i + i {
  box-shadow: inset 1px 0 var(--oa-panel);
}
.labels-sector {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 3px;
  color: var(--oa-muted);
  font-size: 11px;
}
.labels-sector i {
  margin: 0 4px 0 0;
  width: 7px;
  height: 7px;
}
.scores-box h3 {
  margin-bottom: 7px;
}
.scores-box button {
  width: 100%;
  padding: 7px 6px;
  border-radius: 6px;
  display: grid;
  grid-template-columns: 64px 1fr 52px;
  line-height: 1.4;
  font-size: 12px;
}
.scores-box button b {
  text-align: right;
}
.scores-box button:hover,
.stance:hover {
  background: var(--oa-soft);
}
.scores-box button[aria-pressed='true'],
.stance[aria-pressed='true'] {
  background: var(--oa-hover);
  color: var(--oa-pine);
}
.rule {
  position: relative;
  height: 16px;
}
.rule::before {
  position: absolute;
  content: '';
  left: 50%;
  height: 100%;
  border-left: 1px solid var(--oa-faint);
}
.rule i {
  position: absolute;
  top: 3px;
  height: 10px;
  border-radius: 1px;
}
.take {
  background: var(--oa-soft);
  border-radius: 10px;
  font-size: 12px;
  padding: 13px;
  line-height: 1.65;
  color: var(--oa-muted);
}
.take b {
  font-size: 14px;
  color: var(--oa-ink);
}
.take p {
  margin-top: 4px;
}
.evidence-box h2 {
  margin: 10px 0 4px;
}
.individual > div {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  min-height: 29px;
  align-items: center;
  border-bottom: 1px solid var(--oa-grid);
}
.individual span {
  color: var(--oa-muted);
}
.take button {
  margin-top: 7px;
}
.quote {
  margin: 10px 0;
  padding: 11px;
  background: var(--oa-soft);
  border-radius: 7px;
  font-size: 11px;
  color: var(--oa-muted);
}
.quote p {
  font-size: 14px;
  color: var(--oa-ink);
  line-height: 1.5;
  margin: 5px 0;
  overflow-wrap: anywhere;
}
.quote summary,
.quote code {
  font-size: 11px;
}
.stance {
  display: flex;
  justify-content: flex-start;
  width: 100%;
  gap: 7px;
  font-size: 12px;
  padding: 7px 5px;
  border-bottom: 1px solid var(--oa-line);
}
.stance span {
  font-size: 11px;
  color: var(--oa-muted);
}
.stance b {
  margin-left: auto;
}
@media (max-width: 1120px) {
  .meeting-tools .board-info {
    margin-left: 0;
  }
  .board-side {
    gap: 2%;
  }
  .board-side .labels-sector {
    justify-content: flex-start;
    gap: 5px 12px;
  }
}
@media (max-width: 1030px) {
  .mobile-total {
    display: block;
  }
  .board-scroll {
    width: 100%;
  }
  .mrow {
    grid-template-columns: 60px repeat(16, minmax(0, 1fr)) 30px;
  }
  .board-side {
    display: flex;
    flex-wrap: wrap;
    gap: 23px;
  }
  .board-side > .oa-line {
    flex-basis: 100%;
    display: flex;
  }
  .board-side > .take {
    min-width: 32%;
  }
  .board-side .evidence-box {
    display: block;
  }
  .board-side .quote {
    margin: 11px 0;
  }
  .tile {
    height: 33px;
  }
}
@media (max-width: 760px) {
  .board-side {
    display: block;
  }
  .board-side > .oa-line {
    display: flex;
  }
  .board-side > div {
    margin: 0 0 18px;
  }
  .board-side .oa-line .oa-key {
    margin-top: 0;
  }
  .board-info b {
    font-size: 14px;
  }
  .meeting-tools .board-info {
    gap: 6px;
  }
  .view-switch button {
    font-size: 11px;
    padding: 4px 6px;
  }
  .board {
    min-width: 474px;
  }
  .mrow {
    gap: 2px;
  }
}
.swipe-hint {
  display: none;
}
@media (max-width: 520px) {
  .swipe-hint {
    display: block;
    color: var(--oa-muted);
    font-size: 11px;
  }
  .mname,
  .labels span:first-child {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--oa-bg);
    box-shadow: 4px 0 5px -4px var(--oa-line);
  }
  .board-scroll {
    overscroll-behavior-x: contain;
    scroll-padding-left: 63px;
  }
  .board {
    padding-left: 0;
  }
}
</style>
