<script setup lang="ts">
import { computed } from 'vue'
import { useInvestigation } from '../../shared/store'
import { sourceName, shortName, signed, topicName } from '../../shared/labels'
import { restoreEvidence, compareClaim, type BaseSource } from './model'
import RestorePath from './RestorePath.vue'
import Waterfall from './Waterfall.vue'
import FragmentStudy from './FragmentStudy.vue'
import OrderStudy from './OrderStudy.vue'
import { checkOrders, currentStep } from './orders'
const emit = defineEmits<{ trace: []; rules: []; align: [] }>()
const s = useInvestigation()
const source = computed<BaseSource>(() =>
  s.state.source === 'journalist' ? (s.state.restoration?.source ?? 'TROUT') : s.state.source,
)
const order = computed(() => (s.state.restoration?.source === source.value ? s.state.restoration.order : []))
const view = computed(() => restoreEvidence(s.query, s.options, source.value, order.value))
const first = computed(() => view.value.steps[0])
const selected = computed(() => view.value.order.find((g) => g.name === s.state.focus) ?? view.value.order[0])
const record = computed(
  () => selected.value?.rows.find((r) => r.stance_id === s.state.recordId) ?? selected.value?.rows[0],
)
const baseline = computed(() => s.comparison.find((r) => r.source === 'union')!)
const origins = ['TROUT', 'FILAH', 'union'] as const
const charts = { waterfall: '证据瀑布', curve: '双口径曲线', orders: '全部顺序', detail: '拆分证据' } as const
const mode = computed(() => s.state.restoreChart ?? 'curve')
const audit = computed(() => checkOrders(view.value, s.options))
const step = computed(() => currentStep(view.value, selected.value?.name))
const effect = computed(() => audit.value.people.find((x) => x.name === selected.value?.name))
function showOrder(names: string[]) {
  s.change('对照补回顺序 · ' + names.map(shortName).join('、'), {
    restoration: { source: source.value, order: names },
    restoreChart: 'waterfall',
  })
}
const impact = computed(() =>
  view.value.order.filter(
    (p) =>
      p.alone.gap !== null && first.value.result.gap !== null && p.alone.gap * first.value.result.gap < 0,
  ),
)
function setStart(x: BaseSource) {
  s.change('从' + sourceName[x] + '开始补证', {
    source: x,
    missing: false,
    restoration: { source: x, order: source.value === x ? order.value : [] },
  })
}
function resetOrder() {
  s.change('恢复默认的补证顺序', { restoration: { source: source.value, order: [] } })
}
function prioritize(name: string) {
  const next = [name, ...view.value.order.map((g) => g.name).filter((n) => n !== name)]
  s.change('先补回 ' + name, { restoration: { source: source.value, order: next } })
}
function reveal(name: string, id?: string) {
  if (name === source.value) {
    s.chooseSource(source.value)
    return
  }
  const group = view.value.order.find((g) => g.name === name)
  if (!group) return
  s.change('核查遗漏 · ' + name, {
    source: source.value,
    restoration: { source: source.value, order: order.value },
    alignmentKind: 'stance',
    alignmentLayout: 'matrix',
    missing: true,
    tab: 'stance',
    focus: name,
    recordId: id ?? group.rows[0].stance_id,
    search: '',
    highlight: group.rows.map((r) => ({ kind: 'stance', id: r.stance_id })),
  })
}
function align() {
  if (!record.value || !selected.value) return
  reveal(selected.value.name, record.value.stance_id)
  emit('align')
}
function inspect() {
  if (record.value && selected.value) {
    reveal(selected.value.name, record.value.stance_id)
    emit('trace')
  }
}
</script>
<template>
  <section class="study" id="restore-room" aria-labelledby="addtitle">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q3　/　补回证据</div>
        <h2 id="addtitle">
          {{
            mode === 'detail'
              ? '少了哪组证据会改判？'
              : mode === 'orders'
                ? '先补谁，重要吗？'
                : '谁改变了判断？'
          }}
        </h2>
      </div>
      <p>
        从{{ sourceName[source] }}的 <b>{{ view.original.length }}</b> 条到记者版的
        <b>{{ view.all.length }}</b> 条。{{
          source === 'union'
            ? '核查并集以外的参与记录。'
            : sourceName[source] + '的指控' + compareClaim(source, first.result.gap, view.full.gap) + '。'
        }}
      </p>
    </header>
    <div class="story-line top-line">
      <div class="story-switch">
        <button
          v-for="(title, key) in charts"
          :key="key"
          :data-restore-chart="key"
          :aria-pressed="mode === key"
          @click="s.change('补回证据 · ' + title, { restoreChart: key })"
        >
          {{ title }}<small v-if="key === 'orders'"> {{ audit.paths.length }}</small>
        </button>
      </div>
      <div class="story-switch">
        <button
          v-for="k of ['record', 'meeting'] as const"
          :key="k"
          :data-bridge-weight="k"
          :aria-label="'补证切换为' + (k === 'record' ? '逐条等权' : '按人场合并')"
          :aria-pressed="s.state.weighting === k"
          @click="s.change('补证与全局同步计权', { weighting: k })"
        >
          {{ k === 'record' ? '逐条等权' : '按人场合并' }}
        </button>
      </div>
    </div>
    <FragmentStudy
      v-if="mode === 'detail' && selected"
      :series="view"
      :person="selected.name"
      @pick="reveal"
      @trace="emit('trace')"
      @align="emit('align')"
    />
    <div v-else class="story-columns">
      <div class="story-items">
        <div class="story-line">
          <div class="story-switch">
            <button
              v-for="k of origins"
              :key="k"
              :aria-pressed="source === k"
              :data-restore="k"
              @click="setStart(k)"
            >
              从{{ sourceName[k] }}开始
            </button>
          </div>
          <button class="story-action" @click="resetOrder">默认顺序</button>
        </div>
        <div v-if="view.all.length === 0" class="story-empty">
          当前范围没有参与记录，不能计算补回前后的变化。
          <button
            class="story-action"
            @click="s.applyFilters({ ...s.state.filters, members: [], topic: '', meeting: 0 })"
          >
            恢复全部委员、场次和议题
          </button>
        </div>
        <div class="story-empty" v-else-if="!view.order.length">
          当前来源已收录所选范围全部 {{ view.all.length }} 条委员参与，分差 {{ signed(view.full.gap) }}。
        </div>
        <template v-else-if="mode === 'curve'">
          <RestorePath :series="view" :options="s.options" :selected="selected?.name" @pick="reveal" />
          <p class="story-note">
            横轴为补回顺序，虚线只改变计权。点名字或圆点查新增记录。换序会改变中间值，最终样本相同。
          </p>
        </template>
        <template v-else-if="mode === 'waterfall'">
          <Waterfall :series="view" :selected="selected?.name" @pick="reveal" />
          <p class="story-note">
            每步补回一人的参与，再算两行业均分差。斜纹柱从零起算，实心柱接续前一步。各步按未舍入值重算。
          </p>
        </template>
        <OrderStudy
          v-else
          :audit="audit"
          :selected="selected?.name"
          :order="view.order.map((g) => g.name)"
          @pick="reveal"
          @use="showOrder"
        />
        <div class="story-links" v-if="view.order.length > 1 && mode !== 'orders'">
          <span>优先补回</span>
          <button
            v-for="p of view.order"
            :key="p.name"
            :data-priority="p.name"
            @click="prioritize(p.name)"
            :aria-pressed="p === view.order[0]"
          >
            {{ shortName(p.name) }}
          </button>
        </div>
        <div class="story-line story-note">
          <span
            >去重并集 {{ baseline.rows.length }} 条 · {{ signed(baseline.gap) }}　记者版
            {{ view.all.length }} 条 · {{ signed(view.full.gap) }}</span
          ><button class="story-action" @click="emit('rules')">检验 16 种口径 ↓</button>
        </div>
      </div>
      <div v-if="selected && record" class="story-items">
        <div class="story-note" v-if="impact.length && mode === 'curve'">
          单独补回即可让分差翻转的有 {{ impact.map((p) => shortName(p.name)).join('、') }}
        </div>
        <h3>
          <small>{{ s.state.missing && s.state.focus === selected.name ? '已定位' : '遗漏预览' }}</small>
          {{ selected.name }}　{{ selected.rows.length }} 条
        </h3>
        <div v-if="mode !== 'curve' && step && effect" class="detail" aria-live="polite">
          <p v-if="mode === 'waterfall'" class="change" data-step-difference>
            <span>第 {{ step.number }} 步</span>
            <b>{{ signed(step.delta.before) }}</b> 到 <b>{{ signed(step.delta.after) }}</b>
            <span v-if="step.delta.flipped" class="cross">跨过零线</span>
          </p>
          <p v-if="mode === 'waterfall'" class="story-note">
            新增 {{ step.step.added.length }} 条，计分 {{ step.rows.length }} 条。<template
              v-if="step.delta.comparable"
              >旅游均分变化 {{ signed(step.delta.tourism) }}，渔业均分变化
              {{ signed(step.delta.fishing) }}。</template
            ><template v-else>前后存在不可比结果，不计算增量。</template>
          </p>
          <p class="story-read" v-if="effect.count" data-order-range>
            补回 {{ shortName(effect.name) }} 时，<b
              >{{ effect.count }} 种可比顺序中有 {{ effect.crossings }} 种跨零</b
            >。<template v-if="effect.count > 1"
              >本步增量为 {{ signed(effect.min) }} 至 {{ signed(effect.max) }}。</template
            >
          </p>
          <p v-else class="story-read">没有可比较补回前后的顺序。</p>
        </div>
        <p class="story-read">
          起点只补此人 <b>{{ signed(selected.alone.gap) }}</b
          >。记者版只去掉此人 <b>{{ signed(selected.without.gap) }}</b
          >。
        </p>
        <button
          v-if="mode !== 'curve'"
          class="story-action"
          data-split-step
          @click="
            s.change('检验本步议题', { restoreChart: 'detail', fragmentTest: 'omit', fragmentBy: 'topic' })
          "
        >
          少补哪个议题，结论会变？ ↗
        </button>
        <div class="beads">
          <button
            v-for="r of selected.rows"
            :key="r.stance_id"
            :class="r.sector"
            :title="
              '第 ' +
              r.meeting_no +
              ' 场 · ' +
              topicName[r.topic_id] +
              ' · ' +
              (r.sentiment === null ? '未评分' : signed(r.sentiment))
            "
            :aria-label="'定位表态 ' + r.stance_id"
            :aria-pressed="r.stance_id === record.stance_id"
            @click="reveal(selected.name, r.stance_id)"
          >
            <i />
          </button>
        </div>
        <div>
          <p class="story-note">
            每点一条参与记录　<span class="tourism">旅游</span> / <span class="fishing">渔业</span> /
            灰色为其他
          </p>
          <p class="fact">
            第 {{ record.meeting_no }} 场　{{ topicName[record.topic_id] }} ·
            {{ record.item_kind === 'plan' ? '计划' : '讨论' }}　<b>{{
              record.sentiment === null ? '未评分' : signed(record.sentiment, 2)
            }}</b>
          </p>
        </div>
        <p class="story-quote" lang="en">{{ record.reason || '这条记录没有理由。' }}</p>
        <div class="story-links">
          <button class="story-action" data-go-align @click="align">对齐三份材料 ↘</button
          ><button class="story-action" @click="inspect()">去原始证据核对 ↘</button>
        </div>
      </div>
      <p v-else class="story-empty">当前范围内没有需要补回的参与记录。</p>
    </div>
  </section>
</template>
<style scoped>
#restore-room .story-columns .story-items {
  gap: 11px;
}
#restore-room .story-head {
  margin-bottom: 17px;
}
#restore-room .story-head p {
  text-wrap: pretty;
}
#restore-room .top-line {
  margin-bottom: 12px;
}

.top-line {
  margin: 0 0 20px;
  border-bottom: 1px solid var(--muteline);
}
.top-line button {
  font-size: 14px;
  padding-bottom: 9px;
}
.detail {
  display: grid;
  gap: 8px;
}
.change {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 12px;
  font-size: 13px;
  color: var(--book-muted);
}
.change b {
  font:
    600 clamp(24px, 2.4vw, 41px) / 1.15 Georgia,
    serif;
  color: var(--book-ink);
}
.change .cross {
  color: var(--book-action);
}

.beads {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
}
.beads button {
  width: 22px;
  height: 22px;
  color: var(--book-muted);
}
.beads button.tourism {
  color: var(--tour);
}
.beads button.fishing {
  color: var(--fish);
}
.beads i {
  width: 12px;
  height: 12px;
  background: currentColor;
  border-radius: 50%;
}
.beads button[aria-pressed='true'] i,
.beads button:hover i {
  outline: 1px solid currentColor;
  outline-offset: 3px;
}
.fact {
  font-size: 14px;
  margin-top: 17px;
}
</style>
