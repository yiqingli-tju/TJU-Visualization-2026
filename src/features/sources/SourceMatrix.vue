<script setup lang="ts">
import { computed } from 'vue'
import { useInvestigation } from '../../shared/store'
import { sourceName, shortName, signed } from '../../shared/labels'
import type { Source } from '../../shared/types'
import { coverage } from './model'
const s = useInvestigation()
const view = computed(() => coverage(s.query, s.options))
const extent = computed(() =>
  Math.max(
    1,
    ...[
      ...view.value.sources.map((d) => d.result.gap),
      s.simulation?.before.gap,
      s.simulation?.after.gap,
    ].map((v) => Math.ceil(Math.abs(v ?? 0) * 2) / 2),
  ),
)
const trialRange = computed(() => {
  const sim = s.simulation
  if (!sim || sim.before.gap === null || sim.after.gap === null) return
  const start = 50 + (sim.before.gap / extent.value) * 50,
    end = 50 + (sim.after.gap / extent.value) * 50
  return { start, end }
})
const unit = computed(() => (s.state.memberEqual ? '人' : '组'))
function choose(person: string, source: Source) {
  s.change('对照 ' + sourceName[source] + ' · ' + person, {
    source,
    focus: person,
    tab: 'stance',
    recordId: null,
    search: '',
    missing: false,
  })
}
function showShare(share: number | null) {
  return share === null ? '—' : (100 * share).toFixed(0) + '%'
}
</script>
<template>
  <div class="sight">
    <div class="compare-line legend">
      <span>材料 / 参与</span>
      <div class="track-cells">
        <button
          v-for="r in view.people"
          :key="r.name"
          :title="r.name"
          @click="s.focus(s.state.focus === r.name ? null : r.name)"
          :aria-pressed="s.state.focus === r.name"
        >
          {{ shortName(r.name) }}
        </button>
      </div>
      <div class="numbers">
        <span>旅 · 条 / {{ unit }}</span
        ><span>渔 · 条 / {{ unit }}</span>
      </div>
      <span class="axis"
        ><i>−{{ extent }}　渔业较高</i><i>0</i><i>旅游较高　+{{ extent }}</i></span
      >
      <span>分差</span>
    </div>
    <div
      v-for="(d, i) in view.sources"
      :key="d.source"
      class="compare-line"
      :class="{ isCurrent: s.state.source === d.source }"
    >
      <button
        class="source-title"
        @click="s.chooseSource(d.source)"
        :aria-label="'比较' + sourceName[d.source]"
      >
        {{ sourceName[d.source] }} <b>{{ d.rows.length }}</b>
      </button>
      <div class="track-cells">
        <template v-for="r in view.people" :key="r.name">
          <button
            class="vessel"
            :data-who="shortName(r.name)"
            :data-cover="d.source + '|' + r.name"
            :aria-label="
              sourceName[d.source] +
              ' · ' +
              r.name +
              ' ' +
              r.cells[i].rows.length +
              ' 条，覆盖 ' +
              showShare(r.cells[i].share)
            "
            :aria-pressed="s.state.focus === r.name && s.state.source === d.source"
            :class="{
              marked: s.marked('member', r.name) || s.isHovered('member', r.name) || s.state.focus === r.name,
              unseen: !r.cells[i].rows.length,
            }"
            @click="choose(r.name, d.source)"
            @mouseenter="s.hover({ kind: 'member', id: r.name })"
            @mouseleave="s.hover(null)"
            :title="
              r.name +
              ' · ' +
              r.cells[i].rows.length +
              ' / ' +
              r.total +
              ' 条 · 分差 ' +
              signed(r.cells[i].result.gap)
            "
          >
            <svg viewBox="-27 -27 54 54" aria-hidden="true">
              <circle r="21" stroke="currentColor" opacity=".26" fill="none" stroke-width=".9" />
              <path
                v-for="k in r.total"
                :key="k"
                d="M0 -19V-25"
                :transform="'rotate(' + (360 * (k - 1)) / r.total + ')'"
                stroke-width="1.6"
                stroke="currentColor"
                :opacity="k > r.cells[i].rows.length ? 0.11 : 1"
              />
              <text text-anchor="middle" y="5" fill="currentColor">{{ r.cells[i].rows.length }}</text>
            </svg>
            <small>{{ showShare(r.cells[i].share) }}</small>
          </button>
        </template>
      </div>
      <div class="numbers">
        <span
          v-for="k of ['tourism', 'fishing'] as const"
          :key="k"
          :title="(k === 'tourism' ? '旅游' : '渔业') + ' · 均分 ' + signed(d.result[k].mean)"
          >{{ d.result[k].count }} / {{ d.result[k].groups }}</span
        >
      </div>
      <button
        class="score-row measured"
        :data-score="d.source"
        :aria-label="sourceName[d.source] + '分差 ' + signed(d.result.gap)"
        :aria-pressed="s.state.source === d.source"
        @click="s.chooseSource(d.source)"
      >
        <span class="meter"
          ><i
            v-if="d.result.gap !== null"
            :style="{
              left: 50 + 50 * (d.result.gap / extent) + '%',
              color: d.result.gap < 0 ? 'var(--fish)' : 'var(--tour)',
            }"
            ><b
              :style="{
                left: d.result.gap < 0 ? 0 : 'auto',
                right: d.result.gap < 0 ? 'auto' : 0,
                width: 'calc(' + Math.abs(d.result.gap / extent) * 50 + 'cqw)',
              }" /></i
        ></span>
        <strong
          :class="
            d.result.gap == null ? 'na' : d.result.gap < 0 ? 'fishing' : d.result.gap > 0 ? 'tourism' : 'tie'
          "
          >{{ signed(d.result.gap) }}</strong
        >
      </button>
    </div>
    <div v-if="s.simulation && s.state.roster" class="compare-line forecast" data-forecast>
      <b>假设名单</b>
      <span class="sim-members">{{ s.state.roster.map(shortName).join(' · ') }}</span>
      <span class="origin-key">○ 原名单　● 模拟</span>
      <div class="measured">
        <span class="meter">
          <template v-if="trialRange">
            <em
              :style="{
                left: Math.min(trialRange.start, trialRange.end) + '%',
                width: Math.abs(trialRange.end - trialRange.start) + '%',
              }"
            />
            <i class="begin" :style="{ left: trialRange.start + '%' }"></i>
            <i class="end" :style="{ left: trialRange.end + '%' }"></i>
          </template>
        </span>
        <strong>{{ signed(s.simulation.after.gap) }}</strong>
      </div>
    </div>
  </div>
</template>
<style scoped>
.sight {
  margin: 22px 0 4px;
}
.compare-line {
  display: grid;
  grid-template-columns:
    minmax(100px, 0.75fr) minmax(0, 3.2fr) minmax(137px, 1.2fr) minmax(190px, 2.15fr)
    80px;
  gap: 16px;
  align-items: center;
}
.compare-line:not(.legend) {
  min-height: 74px;
}
.legend {
  color: var(--book-muted);
  font-size: 12px;
  padding-bottom: 10px;
}
.legend > span:last-child {
  text-align: right;
}
.track-cells,
.numbers,
.axis,
.source-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0;
}
.track-cells button,
.numbers span {
  flex: 1;
  justify-content: center;
  text-align: center;
}
.legend .track-cells button {
  padding: 5px 0;
}
.source-title {
  width: 100%;
  text-align: left;
  font-size: 14px;
  font-weight: 580;
}
.source-title b,
.numbers span {
  font: 500 13px var(--book-mono);
}
.numbers span {
  display: block;
}
.legend .numbers span {
  font: 12px system-ui;
}
.axis {
  position: relative;
}
.axis i {
  font-style: normal;
}
.axis i:nth-child(2) {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}
.isCurrent .source-title,
.source-title:hover,
.track-cells button[aria-pressed='true'] {
  color: var(--book-action);
  font-weight: 700;
}
.vessel {
  position: relative;
  color: var(--book-tide);
  gap: 0;
  flex-direction: column;
  min-height: 66px;
}
.vessel svg {
  width: 49px;
  height: 49px;
  overflow: visible;
}
.vessel svg text {
  font: 620 15px var(--book-mono);
}
.vessel small {
  font: 10px/1 var(--book-mono);
  color: var(--book-muted);
}
.vessel.unseen {
  color: var(--book-muted);
}
.vessel.unseen svg circle {
  stroke-dasharray: 3 5;
}
.vessel:is(.marked, :hover) {
  color: var(--book-action);
}
.sight .measured {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 80px;
  grid-column: 4/-1;
  background: none;
  border: none;
  gap: 16px;
  border-radius: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  margin: 0;
}
.sight .measured .meter {
  display: block;
  position: relative;
  width: 100%;
  height: 1px;
  background: var(--thread);
  container-type: inline-size;
}
.meter:before {
  content: '';
  left: 50%;
  position: absolute;
  top: -37px;
  bottom: -37px;
  border-left: 1px solid var(--book-hair);
}
.meter i {
  position: absolute;
  top: 0;
  height: 4px;
  width: 0;
  transform: translateY(-50%);
}
.meter i b {
  position: absolute;
  height: 3px;
  background: currentColor;
}
.meter i:after {
  content: '';
  position: absolute;
  left: 0;
  top: 1px;
  height: 11px;
  width: 11px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: currentColor;
  box-shadow: 0 0 0 3px var(--book-bg);
}
.isCurrent .measured .meter i:after,
.measured:hover .meter i:after {
  outline: 1px solid;
  outline-offset: 4px;
}
.sight .measured strong {
  text-align: right;
  font: 560 clamp(16px, 1.35vw, 23px) var(--book-mono);
}
@media (max-width: 1110px) {
  .compare-line {
    grid-template-columns: 86px minmax(0, 3fr) 115px minmax(139px, 2fr) 65px;
    gap: 9px;
  }
  .sight .measured {
    grid-template-columns: 1fr 65px;
    gap: 9px;
  }
  .vessel svg {
    width: 38px;
    height: 38px;
  }
  .axis,
  .legend .numbers span,
  .legend {
    font-size: 10px;
  }
  .numbers span {
    font-size: 11px;
  }
  .source-title {
    font-size: 12px;
  }
}
@media (max-width: 840px) {
  .compare-line {
    grid-template-columns: 85px 1fr 118px;
    gap: 7px 12px;
  }
  .track-cells {
    grid-row: 1;
    grid-column: 2;
  }
  .axis {
    display: none;
  }
  .sight .measured {
    grid-column: 2/4;
    height: 30px;
    min-height: 27px;
    margin: 0 10px 9px 0;
  }
  .meter:before {
    top: -9px;
    bottom: -9px;
  }
  .legend > span:last-child {
    display: none;
  }
}
@media (max-width: 550px) {
  .compare-line {
    grid-template-columns: 1fr 1fr;
    gap: 6px 4px;
  }
  .legend {
    display: none;
  }
  .track-cells {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .source-title {
    justify-content: start;
    gap: 14px;
    font-size: 14px;
  }
  .numbers span {
    white-space: nowrap;
    text-align: right;
  }
  .numbers span:first-child:before {
    content: '旅 ';
  }
  .numbers span + span:before {
    content: '渔 ';
  }
  .track-cells button:before {
    content: attr(data-who);
    font-size: 11px;
  }
  .compare-line:not(.legend) {
    padding-top: 10px;
    margin-bottom: 15px;
    border-top: 1px solid var(--muteline);
  }
  .sight .measured {
    grid-column: 1/-1;
    margin: 0;
  }
}
.forecast {
  border-top: 1px dashed var(--book-hair);
  font-size: 13px;
  color: var(--book-action);
  margin-top: 8px;
}
.forecast .meter em {
  position: absolute;
  top: 0;
  border-bottom: 1.5px dashed currentColor;
}
.forecast .meter i.begin::after {
  background: var(--book-bg);
  border: 1px solid currentColor;
  width: 14px;
  height: 14px;
}
.forecast .meter i.end::after {
  box-shadow: none;
  width: 9px;
  height: 9px;
}
.forecast .origin-key {
  font-size: 11px;
  text-align: center;
}
.forecast .sim-members {
  text-align: center;
}
@media (max-width: 550px) {
  .forecast .sim-members {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .forecast .origin-key {
    text-align: right;
  }
}
</style>
