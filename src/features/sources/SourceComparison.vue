<script setup lang="ts">
import { computed } from 'vue'
import SourceMatrix from './SourceMatrix.vue'
import MemberScores from './MemberScores.vue'
import { baseRoster, useInvestigation } from '../../shared/store'
import { comparisonNotice, directionName, signed, sourceName, shortName } from '../../shared/labels'
import { comparisonIssue, direction, rosterSummary } from '../../shared/analytics'

const store = useInvestigation()
const focusRows = computed(() => store.comparison[3].rows.filter((r) => r.participant === store.state.focus))
const absent = computed(
  () => !!store.state.focus && !store.current.rows.some((r) => r.participant === store.state.focus),
)
function readPerson() {
  const target = focusRows.value[0]
  if (!target) return
  store.change('按委员查原话', {
    source: absent.value ? 'journalist' : store.state.source,
    tab: 'stance',
    search: '',
    missing: false,
    recordId: target.stance_id,
    highlight: [],
  })
  emit('trace')
}
const emit = defineEmits<{ trace: []; restore: [] }>()
const personal = computed(() => store.state.scoreView === 'members')
const claim = (party: 'TROUT' | 'FILAH') => {
  const r = store.comparison.find((x) => x.source === party)!
  const gap = r.gap
  if (gap == null) return comparisonNotice[comparisonIssue(r)!]
  if (Math.abs(gap) < 1e-9) return '两侧均分相等。'
  return gap > 0 === (party === 'FILAH') ? '本方样本内评分同向。' : '评分方向与指控相反。'
}
function prove(party: 'TROUT' | 'FILAH') {
  const ids = store.comparison.find((r) => r.source === party)!.ids
  if (!ids.length) return
  store.change('查阅' + sourceName[party] + '计分记录', {
    source: party,
    focus: null,
    tab: 'stance',
    search: '',
    missing: false,
    recordId: ids[0],
    highlight: ids.map((id) => ({ kind: 'stance', id })),
  })
  emit('trace')
}
const parties = ['TROUT', 'FILAH'] as const
const overlap = computed(
  () => store.comparison[0].rows.length + store.comparison[1].rows.length - store.comparison[2].rows.length,
)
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
  <section id="scores-room" class="study scores" aria-labelledby="score-heading">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q1　/　来源对照</div>
        <h2 id="score-heading">{{ personal ? '谁的分差最大？' : '两方各自听了谁的声音？' }}</h2>
      </div>
      <p v-if="personal">
        两方只收录部分委员。对已收录的人，参与记录与记者版一致。连线两端对比他的旅游与渔业均分。横向间距越大，两行业评分相差越多。
      </p>
      <p v-else>
        两方共有 <b>{{ overlap }}</b> 条参与，合并去重后有
        <b>{{ store.comparison[2].rows.length }}</b> 条。记者版还收录了
        <b>{{ store.comparison[3].rows.length - store.comparison[2].rows.length }}</b> 条。
      </p>
    </header>
    <div class="story-line">
      <div class="story-switch">
        <button
          data-overview="coverage"
          :aria-pressed="!personal"
          @click="store.change('来源覆盖', { scoreView: 'coverage' })"
        >
          来源覆盖
        </button>
        <button
          data-overview="members"
          :aria-pressed="personal"
          @click="store.change('比较委员评分', { scoreView: 'members' })"
        >
          委员评分
        </button>
      </div>
      <p class="story-note" v-if="!personal">
        圆心是条数，覆盖率以本人记者版为分母，浅刻线表示遗漏。<br />分差 = 旅游均分 − 渔业均分。{{
          weightingNote
        }}。
      </p>
      <div class="story-switch">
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
    <MemberScores v-if="personal" @trace="emit('trace')" @restore="emit('restore')" />
    <SourceMatrix v-else />
    <div class="story-line">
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
      <div class="story-line score-foot">
        <span
          >{{ sourceName[store.state.source] }}计入 {{ store.current.ids.length }} /
          {{ store.current.rows.length }} 条</span
        >
        <span v-if="store.focusedScore && store.state.focus" class="focus-comparison">
          {{ shortName(store.state.focus) }}
          {{ absent ? '在当前来源无参与记录' : '个人分差 ' + signed(store.focusedScore.gap) }}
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
    </div>
    <div class="judgments">
      <div v-for="(p, i) in parties" :key="p">
        <button class="story-action" @click="prove(p)" :disabled="!store.comparison[i].ids.length">
          {{ sourceName[p] }}指控偏{{ p === 'TROUT' ? '渔业' : '旅游业' }} ↗
        </button>
        <span>{{ claim(p) }}</span>
      </div>
      <p v-if="store.state.focus" class="story-note">
        <button class="story-action" :disabled="!focusRows.length" @click="readPerson">
          {{ absent ? '切到记者版核对' : '核对' }} {{ shortName(store.state.focus) }} 的原话 ↘
        </button>
      </p>
    </div>
    <p
      class="robustness"
      data-testid="robustness"
      :title="'最小 ' + signed(robust.min) + '，最大 ' + signed(robust.max)"
    >
      <b
        >当前来源 · {{ sourceName[store.state.source] }}{{ store.simulation ? '（不含名单模拟）' : '' }}　{{
          verdict
        }}</b
      >
      {{ robust.total }} 种口径中{{ tally
      }}<template v-if="robust.comparable"
        >，范围 {{ signed(robust.min) }} 至 {{ signed(robust.max) }}</template
      >
    </p>
    <p class="notice" v-if="issue">{{ comparisonNotice[issue] }}</p>
    <div v-if="store.simulation" class="sim-line" data-testid="simulation">
      <span>名单模拟 · 记者版</span>旅游方原名单 <b>{{ signed(store.simulation.before.gap) }}</b> →
      <b>{{ signed(store.simulation.after.gap) }}</b>
      <button class="plain" @click="store.setRoster(null)">退出模拟</button>
      <small
        v-for="s in samples"
        :key="s.label"
        class="sample"
        :class="{ 'sim-excluded': s.excluded.length }"
      >
        {{ s.label }}实际计入 {{ s.count }} / {{ s.people.length }} 人
        <template v-if="s.excluded.length"
          >，未计入 {{ s.excluded.map((p) => shortName(p.name)).join('、') }}</template
        >
        <template v-if="s.issue">。{{ comparisonNotice[s.issue] }}</template>
      </small>
    </div>
  </section>
</template>

<style scoped>
.sample {
  flex-basis: 100%;
}
.scores .score-foot {
  border: 0;
  padding: 0;
  margin: 0;
}
.scores .scope-toggles {
  padding: 0;
}
.scores .robustness {
  font-size: 13px;
  line-height: 1.7;
  color: var(--book-muted);
}
.judgments {
  display: flex;
  flex-wrap: wrap;
  gap: 9px 3.5vw;
  margin-top: 16px;
  border-top: 1px solid var(--muteline);
  padding: 14px 0 6px;
}
.judgments span {
  margin-left: 12px;
}
.scores .means {
  gap: 16px;
}
.scores .means small,
.scores .means b {
  color: inherit;
}
@media (max-width: 760px) {
  .judgments span {
    margin-left: 7px;
    font-size: 12px;
  }
  .scores .story-line {
    gap: 10px;
  }
  .scores .means {
    padding-bottom: 2px;
  }
}
</style>
