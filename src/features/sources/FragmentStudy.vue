<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { useInvestigation } from '../../shared/store'
import { signed, sourceName, shortName, topicName, sectorName } from '../../shared/labels'
import { classify } from './model'
import { fragmentStudy, sortedFragments, type Division, type Experiment, type Fragment } from './fragments'
import type { Series } from './orders'

const props = defineProps<{ series: Series; person: string }>()
const emit = defineEmits<{ pick: [name: string]; trace: []; align: [] }>()
const s = useInvestigation()
const divisions = { topic: '按议题', meeting: '按场次', record: '逐条' }
const mode = computed<Experiment>(() => s.state.fragmentTest ?? 'omit')
const split = computed<Division>(() => s.state.fragmentBy ?? 'topic')
const study = computed(() => fragmentStudy(props.series, s.options, props.person, split.value)!)
const ranked = computed(() => sortedFragments(study.value, mode.value))
const chosen = computed(
  () => ranked.value.find((x) => x.records.some((r) => r.stance_id === s.state.recordId)) ?? ranked.value[0],
)
const current = computed(
  () => chosen.value.records.find((r) => r.stance_id === s.state.recordId) ?? chosen.value.records[0],
)
const base = computed(() =>
  mode.value === 'omit' ? study.value.step.result.gap : study.value.prior.result.gap,
)
const result = computed(() => chosen.value[mode.value])
const flips = computed(() => ranked.value.filter((x) => x[mode.value].flipped))
const eligible = computed(() => ranked.value.filter((x) => x[mode.value].comparable))
const limit = computed(() => {
  const values = ranked.value.map((x) => x[mode.value].after ?? 0).concat([base.value ?? 0, 0])
  const min = Math.min(...values),
    max = Math.max(...values)
  const margin = Math.max(0.01, (max - min) * 0.04)
  return { min: min - margin, max: max + margin }
})
function x(v: number) {
  return ((v - limit.value.min) / (limit.value.max - limit.value.min)) * 100
}
const size = 12
const page = ref(0)
watch(
  [ranked, chosen],
  () => {
    page.value = Math.max(0, Math.floor(ranked.value.indexOf(chosen.value) / size))
  },
  { immediate: true },
)
const shown = computed(() => ranked.value.slice(page.value * size, page.value * size + size))
const action = computed(() => (mode.value === 'omit' ? '暂不补' : '只补'))
function pick(r: Fragment, id?: string) {
  const key = id ?? r.records[0].stance_id
  s.change('拆分证据 · ' + action.value + ' ' + r.label, {
    restoration: { source: props.series.source, order: props.series.order.map((d) => d.name) },
    source: props.series.source,
    alignmentKind: 'stance',
    alignmentLayout: 'matrix',
    tab: 'stance',
    missing: true,
    search: '',
    focus: props.person,
    recordId: key,
    highlight: r.records.map((x) => ({ kind: 'stance', id: x.stance_id })),
  })
}
function open(next: 'trace' | 'align') {
  pick(chosen.value, current.value.stance_id)
  if (next === 'trace') emit('trace')
  else emit('align')
}
</script>
<template>
  <div class="breakdown">
    <div class="story-line intro">
      <div class="story-switch">
        <span>检验哪一步</span>
        <button
          v-for="(g, i) in series.order"
          :key="g.name"
          :data-step-member="g.name"
          :aria-pressed="g.name === person"
          @click="emit('pick', g.name)"
        >
          {{ i + 1 }}　{{ shortName(g.name) }}
        </button>
      </div>
      <div class="story-switch">
        <button
          v-for="(label, k) in divisions"
          :key="k"
          :aria-pressed="split === k"
          :data-division="k"
          @click="s.change('补回分组 · ' + label, { fragmentBy: k })"
        >
          {{ label }}
        </button>
      </div>
    </div>
    <div class="story-columns">
      <div class="story-items">
        <div class="story-line">
          <div class="story-switch">
            <button
              data-experiment="omit"
              :aria-pressed="mode === 'omit'"
              @click="s.change('本步暂不补这一组', { fragmentTest: 'omit' })"
            >
              暂不补这一组
            </button>
            <button
              data-experiment="only"
              :aria-pressed="mode === 'only'"
              @click="s.change('本步只补这一组', { fragmentTest: 'only' })"
            >
              只补这一组
            </button>
          </div>
          <p class="story-note" data-fragment-summary>
            {{ eligible.length }} 组可比　<b>{{ flips.length }} 组反向</b>　{{
              ranked.length - eligible.length
            }}
            组不可比
          </p>
        </div>
        <div class="sensitivity">
          <div class="trace-row axis">
            <span>{{ divisions[split] }}</span
            ><span>条数</span>
            <div class="ruler">
              <b :style="{ left: x(0) + '%' }">0</b>
              <i v-if="base !== null" :style="{ left: x(base) + '%' }"></i>
            </div>
            <span>重算分差</span>
          </div>
          <button
            class="trace-row"
            v-for="g in shown"
            :key="g.key"
            :data-fragment="g.key"
            :data-flip="g[mode].flipped"
            :aria-pressed="g === chosen"
            :title="g.label + ' · ' + g.records.length + ' 条 · ' + signed(g[mode].after)"
            @click="pick(g)"
          >
            <span class="tag-name">{{ g.label }}</span
            ><span class="quantity">{{ g.records.length }}</span>
            <span class="ruler">
              <b :style="{ left: x(0) + '%' }"></b>
              <i v-if="base !== null" :style="{ left: x(base) + '%' }"></i>
              <span v-if="g[mode].after !== null" :class="classify(g[mode].after)" class="moved">
                <span
                  v-if="base !== null"
                  class="distance"
                  :style="{
                    left: Math.min(x(g[mode].after!), x(base)) + '%',
                    width: Math.abs(x(g[mode].after!) - x(base)) + '%',
                  }"
                ></span>
                <span class="dot" :style="{ left: x(g[mode].after!) + '%' }"></span>
              </span>
            </span>
            <strong :class="classify(g[mode].after)">{{ signed(g[mode].after) }}</strong>
          </button>
        </div>
        <div v-if="ranked.length > size" class="pager">
          <button aria-label="上一组拆分记录" :disabled="page === 0" @click="page--">
            <ArrowLeft :size="16" />
          </button>
          <span>{{ 1 + page * size }}–{{ page * size + shown.length }} / {{ ranked.length }}</span>
          <button aria-label="下一组拆分记录" :disabled="(page + 1) * size >= ranked.length" @click="page++">
            <ArrowRight :size="16" />
          </button>
        </div>
        <div class="story-note">
          细实线为零，<template v-if="base !== null"
            >虚线为{{ mode === 'omit' ? '整步补齐后' : '这一步开始前' }}的分差 {{ signed(base) }}。</template
          ><template v-else>参照分差不可比。</template>圆点为重算结果，圈出正负翻转。按变化幅度从大到小排列。
        </div>
      </div>
      <div class="story-items inspection">
        <div class="story-note">
          从{{ sourceName[series.source] }}开始 · 第 {{ study.number }} 步　{{ shortName(person) }} 的
          {{ study.step.added.length }} 条
        </div>
        <h3>{{ action }}「{{ chosen.label }}」</h3>
        <div class="result" data-result aria-live="polite">
          <span>{{ signed(base) }}</span
          ><small>变为</small><b :class="classify(result.after)">{{ signed(result.after) }}</b>
        </div>
        <p class="story-read">
          固定此前 <b>{{ study.prior.rows.length }}</b> 条，本步{{ mode === 'omit' ? '留下' : '仅补' }}
          <b>{{
            mode === 'omit' ? study.step.added.length - chosen.records.length : chosen.records.length
          }}</b>
          条。{{
            result.flipped
              ? '这组记录会改变分差方向。'
              : result.comparable
                ? '分差没有正负翻转。'
                : '前后分差不能比较。'
          }}
        </p>
        <p class="story-note">
          该组 {{ chosen.records.length }} 条中有 {{ chosen.count }} 条参与本步完整计分。此处只改变
          {{ shortName(person) }} 的记录，其他委员和计权不变。
        </p>
        <div class="samples">
          <button
            v-for="r in chosen.records"
            :key="r.stance_id"
            :data-fragment-record="r.stance_id"
            :class="r.sector"
            :title="'第 ' + r.meeting_no + ' 场 · ' + topicName[r.topic_id] + ' · ' + signed(r.sentiment, 2)"
            :aria-label="'核查 ' + r.stance_id"
            :aria-pressed="current === r"
            @click="pick(chosen, r.stance_id)"
          >
            <i :class="{ plan: r.item_kind === 'plan' }"></i>
          </button>
        </div>
        <div class="story-note">
          圆为讨论，菱形为计划。选中第 {{ current.meeting_no }} 场 · {{ sectorName[current.sector] }} ·
          {{ current.sentiment === null ? '未评分' : signed(current.sentiment, 2) }}
        </div>
        <p class="story-quote" lang="en">{{ current.reason || '无文字理由' }}</p>
        <code>{{ current.stance_id }}</code>
        <div class="story-links">
          <button class="story-action" data-fragment-align @click="open('align')">对齐这组证据 ↘</button
          ><button class="story-action" data-fragment-trace @click="open('trace')">核查原文 ↘</button>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.intro {
  margin: 6px 0 21px;
}
.intro span {
  color: var(--book-muted);
  font-size: 13px;
}
.trace-row {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(114px, 25%) 38px 1fr 87px;
  align-items: stretch;
  gap: 10px;
  font-size: 13px;
  line-height: 1.3;
  text-align: right;
  min-height: 35px;
}
.trace-row > :not(.ruler) {
  align-self: center;
}
.trace-row:not(.axis):hover,
.trace-row[aria-pressed='true'] {
  background: var(--ghost);
}
.trace-row[aria-pressed='true'] .tag-name {
  font-weight: 700;
  color: var(--book-action);
}
.trace-row > :first-child {
  text-align: left;
  padding-left: 6px;
}
.quantity {
  font: 12px var(--book-mono);
  color: var(--book-muted);
}
.axis {
  min-height: 25px;
  font-size: 12px;
  color: var(--book-muted);
}
.trace-row > strong {
  font: 600 14px var(--book-mono);
  padding-right: 3px;
}
.ruler {
  display: block;
  position: relative;
}
.ruler i,
.ruler b {
  height: 100%;
  width: 0;
  position: absolute;
  top: 0;
}
.ruler b {
  border-left: 1px solid var(--book-muted);
}
.ruler i {
  border-left: 1px dashed var(--book-muted);
  opacity: 0.75;
}
.axis .ruler b {
  border: 0;
  font: 12px var(--book-mono);
  text-indent: -3px;
}
.moved .distance {
  position: absolute;
  top: 50%;
  height: 2px;
  background: currentColor;
  transform: translateY(-50%);
  opacity: 0.69;
}
.moved .dot {
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  background: currentColor;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}
[data-flip='true'] .dot {
  outline: 1px solid;
  outline-offset: 3px;
}
.result {
  display: flex;
  align-items: baseline;
  gap: 12px;
  font:
    500 clamp(28px, 2.8vw, 44px) Georgia,
    serif;
  flex-wrap: wrap;
}
.result small {
  font: 13px system-ui;
  color: var(--book-muted);
}
.inspection .story-quote {
  font-size: clamp(17px, 1.45vw, 24px);
}
.samples,
.pager {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.pager {
  justify-content: flex-end;
  color: var(--book-muted);
  gap: 12px;
  font-size: 12px;
}
.pager button {
  padding: 4px 8px;
}
.samples button {
  width: 24px;
  height: 24px;
}
.samples i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: currentColor;
}
.samples .plan {
  width: 10px;
  height: 10px;
  border-radius: 1px;
  transform: rotate(45deg);
}
.samples button[aria-pressed='true'] i,
.samples button:hover i {
  outline: 1px solid;
  outline-offset: 3px;
}
@media (max-width: 620px) {
  .trace-row {
    grid-template-columns: 92px 23px 1fr 65px;
    gap: 5px;
    font-size: 11px;
  }
  .trace-row > strong {
    font-size: 12px;
  }
  .trace-row > :first-child {
    padding: 2px;
  }
}
</style>
