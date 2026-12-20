<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInvestigation } from '../../shared/store'
import { sourceName, signed, comparisonNotice, shortName } from '../../shared/labels'
import { comparisonIssue, type FullScoreOptions } from '../../shared/analytics'
import { classify, specKey, specLabel, contrastPairs } from './model'
const emit = defineEmits<{ trace: [] }>()
const s = useInvestigation()
const data = computed(() => s.robustness)
const runs = computed(() =>
  [...data.value.runs].sort(
    (a, b) => (a.score.gap ?? 3) - (b.score.gap ?? 3) || specKey(a.options).localeCompare(specKey(b.options)),
  ),
)
const bound = computed(() =>
  Math.max(0.05, Math.ceil(Math.max(Math.abs(data.value.min ?? 0), Math.abs(data.value.max ?? 0)) * 20) / 20),
)
const y = (v: number) => 50 - (41 * v) / bound.value
const issue = computed(() => comparisonIssue(s.current))
const comparisons = computed(() => contrastPairs(data.value))
const paired = ref({ k: 3, index: 0 })
const chosen = computed(() => comparisons.value[paired.value.k])
const pair = computed(() => chosen.value.pairs[paired.value.index])
const isPair = (o: FullScoreOptions) =>
  [pair.value.before, pair.value.after].some((p) => specKey(p.options) === specKey(o))
function selectPair(k: number, index: number) {
  paired.value = { k, index }
}
s.$onAction(({ name }) => {
  if (name === 'reset') paired.value = { k: 3, index: 0 }
})
const flags = ['按人场合并', '排除住房', '海鲜节跨业', '委员等权']
function choose(o: FullScoreOptions) {
  s.change('切换统计口径 · ' + specLabel(o), o)
}
function open() {
  const ids = s.current.ids
  if (!ids.length) return
  s.change('追查计分记录 · ' + sourceName[s.state.source], {
    search: '',
    focus: null,
    recordId: ids[0],
    tab: 'stance',
    missing: false,
    highlight: ids.map((id) => ({ kind: 'stance', id })),
  })
  emit('trace')
}
</script>
<template>
  <section class="study" id="rules-room" aria-label="多元宇宙分析">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q3　/　多元宇宙分析</div>
        <h2>换种算法，还成立吗？</h2>
      </div>
      <p>
        {{ sourceName[s.state.source] }}的 16 种统计口径中，<b>{{ data.positive }}</b> 种旅游较高，<b>{{
          data.negative
        }}</b>
        种渔业较高。相等 {{ data.zero }} 种，不可比 {{ data.total - data.comparable }} 种。
      </p>
    </header>
    <div class="story-columns specs-layout">
      <div class="plot-box">
        <div class="edge-legend story-note">
          <span>16 种口径　按分差从小到大排列</span><span>● 启用　○ 关闭</span>
        </div>
        <div class="curve">
          <div class="scale-labels">
            <span class="tourism">+{{ bound }}</span
            ><span>0</span><span class="fishing">−{{ bound }}</span>
          </div>
          <div class="choices-list">
            <span v-for="t of flags" :key="t">{{ t }}</span>
          </div>
          <div class="columns">
            <button
              v-for="r of runs"
              :key="specKey(r.options)"
              class="run"
              :data-spec="specKey(r.options)"
              :aria-pressed="specKey(s.options) === specKey(r.options)"
              :aria-label="specLabel(r.options) + ' ' + signed(r.score.gap)"
              :title="specLabel(r.options) + ' · ' + signed(r.score.gap)"
              @click="choose(r.options)"
              :class="[classify(r.score.gap), { paired: isPair(r.options) }]"
            >
              <span class="stem">
                <i
                  v-if="r.score.gap !== null"
                  :style="{
                    top: Math.min(50, y(r.score.gap)) + '%',
                    height: Math.abs(50 - y(r.score.gap)) + '%',
                  }"
                  ><b :style="{ top: r.score.gap < 0 ? '100%' : '0' }"
                /></i>
                <em v-else>×</em>
              </span>
              <small>{{ r.score.gap === null ? '缺' : signed(r.score.gap) }}</small>
              <span class="bits">
                <i v-for="(v, k) of specKey(r.options)" :key="k" :class="{ filled: v === '1' }"></i>
              </span>
            </button>
          </div>
        </div>
      </div>
      <div class="story-items">
        <h3>{{ sourceName[s.state.source] }} · 当前口径</h3>
        <strong class="read-value" :class="classify(s.current.gap)">{{ signed(s.current.gap) }}</strong>
        <div class="story-note">
          旅游 {{ s.current.tourism.count }} 条　{{ signed(s.current.tourism.mean) }}<br />渔业
          {{ s.current.fishing.count }} 条　{{ signed(s.current.fishing.mean) }}
        </div>
        <p class="story-read">{{ specLabel(s.options) }}。</p>
        <p v-if="issue" class="story-read">{{ comparisonNotice[issue] }}</p>
        <p v-if="s.state.memberEqual" class="story-read">
          可配对 {{ s.current.comparable.length }} 人　{{ s.current.comparable.map(shortName).join('、') }}
        </p>
        <button class="story-action" :disabled="!s.current.ids.length" @click="open">
          核查去重后的 {{ s.current.ids.length }} 条计分记录 ↘
        </button>
        <p class="story-note">点列切换四项规则，全局重算。× 表示不可比。口径计数不代表偏向概率。</p>
      </div>
    </div>
    <div class="twins">
      <div>
        <h3>只改一项，有几对翻转？</h3>
        <p class="story-note">
          其余三项不变。每个点是一对口径，点选后可核对两端。深色表示翻转，斜线表示不可比。
        </p>
      </div>
      <div class="pairsets">
        <div v-for="(group, k) in comparisons" :key="group.key" class="pair-line">
          <span>{{ group.name }}</span>
          <button
            v-for="(p, i) in group.pairs"
            :key="i"
            :data-pair="group.key + '-' + i"
            :aria-pressed="paired.k === k && paired.index === i"
            :aria-label="
              group.name +
              '第 ' +
              (i + 1) +
              ' 对 ' +
              signed(p.before.score.gap) +
              ' 至 ' +
              signed(p.after.score.gap)
            "
            :title="specLabel(p.before.options) + ' → ' + specLabel(p.after.options)"
            @click="selectPair(k, i)"
            :class="{ flip: p.flipped, absent: !p.comparable }"
          >
            <i />
          </button>
          <b>{{ group.flips.length }} / {{ group.comparable }}</b>
        </div>
      </div>
      <div>
        <p class="story-note">
          菱形对应的两列 · {{ chosen.name }}　{{
            pair.comparable ? (pair.flipped ? '反向' : '未反向') : '不可比'
          }}
        </p>
        <div class="story-links">
          <button
            v-for="(r, i) in [pair.before, pair.after]"
            :key="i"
            :class="classify(r.score.gap)"
            :data-apply-pair="i"
            :title="specLabel(r.options)"
            @click="choose(r.options)"
          >
            {{ i ? chosen.on : chosen.off }} <b>{{ signed(r.score.gap) }}</b>
          </button>
        </div>
        <small>点上方数值可应用任一端。分母只含两端都可比的组合对。</small>
      </div>
    </div>
  </section>
</template>
<style scoped>
.specs-layout {
  grid-template-columns: minmax(0, 2.6fr) minmax(0, 1fr);
  align-items: center;
}
.edge-legend {
  display: flex;
  justify-content: space-between;
}
.curve {
  position: relative;
  --h: clamp(207px, 29vh, 335px);
  --leg: 119px;
  --col: 82px;
  margin: 10px 0 0 var(--col);
}
.columns {
  display: grid;
  grid-template-columns: repeat(16, 1fr);
}
.run {
  display: flex;
  flex-direction: column;
  gap: 0;
  position: relative;
  transition: background 0.16s;
}
.run[aria-pressed='true'],
.run:hover {
  background: var(--ghost);
}
.stem {
  display: block;
  height: var(--h);
  width: 100%;
  position: relative;
  background: linear-gradient(
    to bottom,
    transparent calc(50% - 0.5px),
    var(--thread) calc(50% - 0.5px),
    var(--thread) calc(50% + 0.5px),
    transparent calc(50% + 0.5px)
  );
}
.stem i {
  position: absolute;
  left: 50%;
  width: 2px;
  background: currentColor;
  transform: translateX(-50%);
}
.stem b {
  position: absolute;
  width: 12px;
  height: 12px;
  background: inherit;
  left: 50%;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}
.stem em {
  font-size: 18px;
  font-style: normal;
  position: absolute;
  transform: translate(-50%, -50%);
  top: 50%;
}
.run[aria-pressed='true'] .stem b,
.run:hover .stem b {
  outline: 1px solid currentColor;
  outline-offset: 4px;
}
.run small {
  font: 500 clamp(9px, 0.76vw, 13px) var(--book-mono);
  height: 34px;
  color: inherit;
  letter-spacing: -0.045em;
}
.bits,
.choices-list {
  height: var(--leg);
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
}
.bits {
  width: 100%;
  color: var(--book-muted);
}
.bits i {
  width: 10px;
  height: 10px;
  border: 1px solid currentColor;
  opacity: 0.4;
  border-radius: 50%;
}
.bits i.filled {
  background: currentColor;
  opacity: 1;
}
.run[aria-pressed='true'] .bits {
  color: var(--book-action);
}
.scale-labels,
.choices-list {
  position: absolute;
  left: calc(var(--col) * -1);
  width: calc(var(--col) - 10px);
  font-size: 12px;
  color: var(--book-muted);
}
.scale-labels {
  height: var(--h);
  top: 0;
}
.scale-labels span {
  position: absolute;
  right: 0;
  top: 9%;
  transform: translateY(-50%);
  font: 500 12px var(--book-mono);
}
.scale-labels span:nth-child(2) {
  top: 50%;
}
.scale-labels span:last-child {
  top: 91%;
}
.choices-list {
  bottom: 0;
  align-items: end;
}
.read-value {
  font:
    italic 500 clamp(42px, 5vw, 80px) / 1.05 Georgia,
    serif;
  letter-spacing: -0.04em;
}
@media (max-width: 1240px) {
  .run small {
    writing-mode: vertical-lr;
    height: 49px;
    font-size: 10px;
  }
  .curve {
    --col: 78px;
  }
}
@media (max-width: 890px) {
  .specs-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .story-items {
    display: flex;
    flex-flow: row wrap;
    align-items: center;
  }
  .read-value {
    font-size: 36px;
  }
}
@media (max-width: 550px) {
  .curve {
    --col: 65px;
    --h: 166px;
  }
  .stem b {
    width: 8px;
    height: 8px;
  }
  .choices-list {
    font-size: 10px;
  }
  .bits i {
    width: 7px;
    height: 7px;
  }
  .edge-legend {
    font-size: 10px;
  }
  .run[aria-pressed='true'] .stem b {
    outline-offset: 2px;
  }
}
.twins {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 3vw;
  align-items: center;
  padding: 26px 0 0;
  margin-top: 24px;
  border-top: 1px solid var(--muteline);
}
.twins h3 {
  font-size: 19px;
  margin: 0 0 6px;
}
.pair-line {
  display: grid;
  grid-template-columns: 84px repeat(8, 1fr) 48px;
  align-items: center;
  font-size: 12px;
}
.pair-line button {
  height: 26px;
  min-width: 16px;
}
.pair-line i {
  height: 9px;
  width: 9px;
  border-radius: 50%;
  background: var(--thread);
}
.pair-line b {
  text-align: right;
  font: 550 13px var(--book-mono);
}
.flip i {
  background: var(--book-action);
}
.absent i {
  background: none;
  border-radius: 0;
  height: 1px;
  transform: rotate(-45deg);
  background-color: var(--book-muted);
}
.pair-line button:is(:hover, [aria-pressed='true']) i {
  outline: 1px solid var(--book-action);
  outline-offset: 3px;
}
.run.paired:before {
  content: '';
  position: absolute;
  top: -5px;
  width: 5px;
  height: 5px;
  background: var(--book-action);
  transform: rotate(45deg);
}
.twins .story-links button {
  font-size: 12px;
}
.twins .story-links b {
  font: 560 16px var(--book-mono);
}
@media (max-width: 880px) {
  .twins {
    grid-template-columns: 1fr;
    gap: 15px;
  }
}
</style>
