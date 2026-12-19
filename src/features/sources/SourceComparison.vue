<script setup lang="ts">
import { computed } from 'vue'
import { scaleLinear } from 'd3'
import { ArrowRight, ChartNoAxesColumn, Check } from '@lucide/vue'
import { baseRoster, useInvestigation } from '../../shared/store'
import { comparisonNotice, directionName, signed, sourceName, shortName } from '../../shared/labels'
import { comparisonIssue, direction, rosterSummary } from '../../shared/analytics'

const store = useInvestigation()
const scale = scaleLinear().domain([0, 2]).range([0, 50]).clamp(true)
const unit = computed(() => (store.state.weighting === 'record' ? '条' : '组'))
function mode(weighting: 'record' | 'meeting') {
  store.change(weighting === 'record' ? '逐条等权' : '同人同场同行业合并', { weighting })
}
const robust = computed(() => store.robustness)
const verdict = computed(() => directionName[direction(robust.value)])
const issue = computed(() => comparisonIssue(store.current))
const weightingNote = computed(() => {
  if (store.state.memberEqual) {
    const unitName = unit.value === '条' ? '记录' : '场次'
    return `先按${unitName}求个人各行业均分，再对可配对委员等权`
  }
  return unit.value === '条' ? '每条有效参与记录权重相同' : '同人、同场、同行业先取均值，再按组等权'
})
const samples = computed(() => {
  if (!store.simulation || !store.state.roster) return []
  const equal = store.state.memberEqual
  return [
    { label: '原名单', ...rosterSummary(store.simulation.before, baseRoster, equal) },
    { label: '模拟名单', ...rosterSummary(store.simulation.after, store.state.roster, equal) },
  ]
})
const tally = computed(() => {
  const r = robust.value
  return [
    ['旅游较高', r.positive],
    ['渔业较高', r.negative],
    ['相等', r.zero],
    ['不可比', r.total - r.comparable],
  ]
    .filter(([label, n]) => n || label === '旅游较高' || label === '渔业较高')
    .map(([label, n]) => label + ' ' + n + ' 种')
    .join('、')
})
</script>

<template>
  <section class="panel scores" aria-labelledby="score-heading">
    <div class="panel-head">
      <h2 id="score-heading"><ChartNoAxesColumn />行业态度分差</h2>
      <div class="seg">
        <button :aria-pressed="unit === '条'" @click="mode('record')">逐条等权</button>
        <button
          title="同一委员、同一场会议、同一行业先求均值。开启委员等权时，先在每人各行业内按场次平均"
          :aria-pressed="unit === '组'"
          @click="mode('meeting')"
        >
          按人场合并
        </button>
      </div>
    </div>
    <p class="caption">
      旅游均分 − 渔业均分
      <span class="help-label">{{ weightingNote }}</span>
    </p>
    <div class="score-grid score-axis">
      <span>来源</span>
      <div><span>−2</span><span>渔业较高</span><span>0</span><span>旅游较高</span><span>+2</span></div>
      <span>样本与计权单位</span><span>分差</span>
    </div>
    <button
      v-for="r in store.comparison"
      :key="r.source"
      class="score-grid score-row"
      :data-score="r.source"
      :aria-pressed="store.state.source === r.source"
      @click="store.chooseSource(r.source)"
    >
      <span><Check v-if="store.state.source === r.source" />{{ sourceName[r.source] }}</span>
      <span class="diverge">
        <i
          v-if="r.gap !== null"
          :class="r.gap >= 0 ? 'tourism' : 'fishing'"
          :style="{ width: scale(Math.abs(r.gap)) + '%', left: (r.gap >= 0 ? 50 : 50 - scale(-r.gap)) + '%' }"
        ></i>
      </span>
      <span class="cohorts" :title="'旅游 / 渔业 · 样本条数与' + (store.state.memberEqual?'实际人数':'计权单位数')">
        <small v-for="key in (['tourism','fishing'] as const)" :key="key">{{key==='tourism'?'旅':'渔'}} {{r[key].count}} 条 · {{r[key].groups}}{{store.state.memberEqual?'人':'组'}}</small>
      </span>
      <strong :class="r.gap === null ? 'muted' : r.gap >= 0 ? 'pos' : 'neg'">{{ signed(r.gap) }}</strong>
    </button>
    <div class="means">
      <span v-for="k in ['tourism', 'fishing'] as const" :key="k" :class="k">
        <i class="dot"></i>{{ k === 'tourism' ? '旅游' : '渔业' }}
        <b>{{ signed(store.current[k].mean) }}</b>
        <small
          >{{ store.current[k].count }} 条{{
            store.state.memberEqual
              ? ' / ' + store.current[k].groups + ' 人'
              : unit === '组'
                ? ' / ' + store.current[k].groups + ' 组'
                : ''
          }}</small
        >
      </span>
    </div>
    <div class="between score-foot">
      <span
        >{{ sourceName[store.state.source] }}计入 {{ store.current.ids.length }} /
        {{ store.current.rows.length }} 条</span
      >
      <span v-if="store.focusedScore && store.state.focus" class="focus-comparison">
        {{ shortName(store.state.focus) }} 个人分差 {{ signed(store.focusedScore.gap) }}
      </span>
      <label
        ><input
          type="checkbox"
          :checked="store.state.excludeHousing"
          @change="
            store.change(store.state.excludeHousing ? '恢复住房议题' : '排除住房议题', {
              excludeHousing: !store.state.excludeHousing,
            })
          "
        />排除住房议题</label
      >
    </div>
    <div class="row scope-toggles">
      <label title="海鲜节同时标注旅游与小渔船。勾选后同一条记录同时计入两个行业"
        ><input
          type="checkbox"
          :checked="store.state.seafood === 'both'"
          @change="
            store.change(store.state.seafood === 'both' ? '海鲜节单列为混合' : '海鲜节计入两个行业', {
              seafood: store.state.seafood === 'both' ? 'exclude' : 'both',
            })
          "
        />海鲜节两边都算</label
      >
      <label title="先算每位委员的行业分差，只保留两个行业都有有效评分的委员，再等权平均"
        ><input
          type="checkbox"
          :checked="store.state.memberEqual"
          @change="
            store.change(store.state.memberEqual ? '取消委员等权' : '每位委员等权', {
              memberEqual: !store.state.memberEqual,
            })
          "
        />每位委员等权</label
      >
      <small v-if="store.state.memberEqual" class="help-label">
        {{ sourceName[store.state.source] }}纳入 {{ store.current.comparable.length }} 人
        {{ store.current.comparable.map(shortName).join('、') }}
      </small>
    </div>
    <p
      class="robustness"
      data-testid="robustness"
      :title="'最小 ' + signed(robust.min) + '，最大 ' + signed(robust.max)"
    >
      <b>当前来源 · {{ sourceName[store.state.source] }}{{ store.simulation ? '（不含名单模拟）' : '' }}　{{ verdict }}</b>
      {{ robust.total }} 种口径中{{ tally }}<template v-if="robust.comparable">，范围 {{ signed(robust.min) }} 至 {{ signed(robust.max) }}</template>
    </p>
    <p class="notice" v-if="issue">{{ comparisonNotice[issue] }}</p>
    <div v-if="store.simulation" class="sim-line" data-testid="simulation">
      <span>名单模拟 · 记者版</span>旅游方原名单 <b>{{ signed(store.simulation.before.gap) }}</b
      ><ArrowRight /><b>{{ signed(store.simulation.after.gap) }}</b>
      <button class="plain" @click="store.setRoster(null)">退出模拟</button>
      <small v-for="s in samples" :key="s.label" class="sample" :class="{ 'sim-excluded': s.excluded.length }">
        {{ s.label }}实际计入 {{ s.count }} / {{ s.people.length }} 人
        <template v-if="s.excluded.length">，未计入 {{ s.excluded.map((p) => shortName(p.name)).join('、') }}</template>
        <template v-if="s.issue">。{{ comparisonNotice[s.issue] }}</template>
      </small>
    </div>
  </section>
</template>

<style scoped>
.sample {
  flex-basis: 100%;
}
.scores .score-grid{grid-template-columns:78px minmax(0,1fr) 118px 70px}
.cohorts{display:flex;flex-direction:column;font-size:12px;text-align:right}
.cohorts small{color:var(--book-muted);font-variant-numeric:tabular-nums}
@media(max-width:1050px){.scores .score-grid{grid-template-columns:66px 1fr 96px 61px;gap:4px}.score-axis div span:nth-child(even){display:none}}
@media(max-width:530px){.scores .score-grid{grid-template-columns:52px 1fr 83px 52px;gap:3px;padding-inline:0}.cohorts small{font-size:10px}.score-axis span{font-size:10px}.scores .score-row svg{display:none}}
</style>
