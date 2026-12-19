<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ChevronRight, Info, CalendarDays } from '@lucide/vue'
import { db, getEvidence } from '../../shared/data'
import { signed, sourceName, sectorName, topicName, shortName } from '../../shared/labels'
import { multiverse, score } from '../../shared/analytics'
import { dateLabel, fmt, useAtlas } from './atlas'
import type { MeetingCell } from './model'
import TimeComparison from './TimeComparison.vue'
const a = useAtlas()
const scoring = ref(false)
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
  return {
    backgroundColor:
      'rgba(' +
      (primary ? '14,123,112' : '53,100,163') +
      ',' +
      (0.18 + 0.82 * Math.sqrt(n / peak.value)) +
      ')',
    color: n / peak.value > 0.25 ? 'white' : '#193745',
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
    color: ['#0f8377', '#cc7037', '#748da6', '#b6c3c6'][i],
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
    if (a.activeCell && window.innerWidth <= 760) detail.value?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="oa-surface assembly">
    <section class="matrix">
      <div class="oa-line">
        <h2>会议参与 <small>按会议序号</small></h2>
        <div class="view-switch">
          <button :aria-pressed="!scoring" @click="scoring = false">讨论与计划</button>
          <button :aria-pressed="scoring" @click="scoring = true">评分状态</button>
        </div>
      </div>
      <div class="oa-line board-info">
        <div data-testid="meeting-summary">
          <b>{{ a.board.discussions }}</b> 条讨论参与　<b>{{ a.board.plans }}</b> 条计划参与　涉及
          <b>{{ a.board.distinctPlans }}</b> 项计划
        </div>
        <span v-if="!scoring"><i />上格讨论 <i class="plans" />下格计划</span>
        <span v-else><i />有评分 <i class="zero" />零分 <i class="absent" />未评分</span>
      </div>
      <div class="board-scroll">
        <div class="board">
          <div class="labels mrow">
            <span>委员</span>
            <span
              v-for="m in db.meetings"
              :key="m.meeting_no"
              :class="{ known: a.board.dates[m.meeting_no] }"
              :title="a.board.dates[m.meeting_no] || '仅有场次序号'"
              >{{ String(m.meeting_no).padStart(2, '0') }}</span
            >
            <span>参与</span>
          </div>
          <div
            class="mrow"
            v-for="r in a.board.rows"
            :key="r.name"
            :class="{
              focus: a.focus === r.name || a.hovered('member', r.name),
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
              <template v-if="!c.records.length">·</template>
              <template v-else-if="scoring">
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
            <strong>{{ r.stances }}</strong>
          </div>
        </div>
      </div>
      <div class="micro" v-if="cellInfo">
        <b>{{ shortName(cellInfo.name) }} · 第 {{ cellInfo.no }} 场</b>　{{ describe(cellInfo) }}
      </div>
      <div class="micro" v-else><Info />点格子查看证据。圆点表示无可见记录，不能据此断定缺席。</div>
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
    </section>
    <aside class="board-side oa-scroll" ref="detail">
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
                  background: s.gap < 0 ? '#ca6c33' : '#168575',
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
  <TimeComparison />
</template>
<style scoped>
.assembly {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--oa-inspector);
}
.matrix,
.board-side {
  padding: clamp(14px, 1.5vw, 24px);
  min-width: 0;
}
.matrix {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 11px;
  min-height: 398px;
}
.view-switch {
  display: flex;
  background: #f0f4f3;
  border-radius: 7px;
  padding: 3px;
}
.view-switch button {
  font-size: 12px;
  line-height: 1.5;
  color: #52696e;
  padding: 4px 10px;
  border-radius: 5px;
}
.view-switch button[aria-pressed='true'] {
  background: white;
  color: var(--oa-pine);
  font-weight: 650;
  box-shadow: 0 1px 4px #1a414614;
}
.board-info {
  color: #546f74;
  font-size: 12px;
}
.board-info b {
  font-size: 16px;
  color: #173c43;
}
.board-info span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.board-info i,
.labels-sector i {
  background: #0e7b70;
  border-radius: 2px;
  width: 10px;
  height: 10px;
  display: inline-block;
  margin-left: 6px;
}
.board-info .plans {
  background: #3564a3;
}
.board-scroll {
  overflow-x: auto;
  scrollbar-width: thin;
}
.board {
  min-width: 526px;
  padding: 2px;
}
.mrow {
  display: grid;
  grid-template-columns: clamp(56px, 7vw, 89px) repeat(16, minmax(0, 1fr)) 33px;
  gap: clamp(3px, 0.4vw, 7px);
  font-size: 12px;
  align-items: center;
  padding: 2.5px 0;
  border-radius: 5px;
}
.labels {
  color: #597379;
  font-size: 11px;
  text-align: center;
  margin-bottom: 4px;
}
.labels span:first-child {
  text-align: left;
  padding-left: 5px;
}
.labels .known {
  color: #986526;
  font-weight: 650;
  background: #fff3dc;
  border-radius: 4px;
}
.mrow strong {
  text-align: center;
}
.mrow.focus {
  background: #e2f3ec;
}
.mrow.related .mname {
  color: #24518b;
  background: #deedff;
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
  background: #edf3f2;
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
  color: #93a9ab;
}
.tile.known.blank {
  background: #f8f4eb;
}
.tile:hover:not(.blank),
.tile.marked {
  outline: 1.5px solid #4a69a4;
  outline-offset: 1px;
}
.tile[aria-pressed='true'] {
  outline: 2px solid #112d3d;
  outline-offset: 1px;
}
.tile .rated {
  background: #247e71;
  color: white;
}
.tile .zero,
.board-info i.zero {
  background: #fff;
  color: #4e6568;
  border: 1px solid #809697;
  border-radius: 4px;
}
.tile .absent,
.board-info i.absent {
  background: repeating-linear-gradient(-45deg, #f4dfca 0 2px, #fff6e9 2px 5px);
  color: #7a491a;
}
.micro,
.date-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  min-height: 20px;
  gap: 6px;
  font-size: 12px;
  color: #49656b;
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
  min-height: 100%;
  height: 0;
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
  background: #eef2f1;
}
.band i + i {
  box-shadow: inset 1px 0 white;
}
.labels-sector {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 3px;
  color: #526b70;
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
  background: #f0f5f5;
}
.scores-box button[aria-pressed='true'],
.stance[aria-pressed='true'] {
  background: #e8f4f1;
  color: #0a6159;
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
  border-left: 1px solid #97afae;
}
.rule i {
  position: absolute;
  top: 3px;
  height: 10px;
  border-radius: 1px;
}
.take {
  background: #f0f6f6;
  border-radius: 10px;
  font-size: 12px;
  padding: 13px;
  line-height: 1.65;
  color: #416169;
}
.take b {
  font-size: 14px;
  color: #104b4b;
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
  border-bottom: 1px solid #e4eeed;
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
  background: #f3f7f6;
  border-radius: 7px;
  font-size: 11px;
  color: #557075;
}
.quote p {
  font-size: 14px;
  color: #1e3f44;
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
  color: #637b82;
}
.stance b {
  margin-left: auto;
}
@media (max-width: 900px) {
  .assembly {
    grid-template-columns: minmax(0, 1fr) 280px;
  }
  .tile {
    font-size: 10px;
  }
  .board {
    min-width: 485px;
  }
  .matrix,
  .board-side {
    padding: 12px;
  }
}
@media (max-width: 760px) {
  .assembly {
    grid-template-columns: 1fr;
  }
  .board-side {
    min-height: 0;
    height: auto;
    max-height: 480px;
    border-left: 0;
    border-top: 1px solid var(--oa-line);
  }
  .board-info b {
    font-size: 14px;
  }
  .view-switch button {
    font-size: 11px;
    padding: 4px 6px;
  }
}
</style>
