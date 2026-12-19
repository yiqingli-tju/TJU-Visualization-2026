<script setup lang="ts">
import { computed, ref } from 'vue'
import { shortName } from '../../shared/labels'
import { useInvestigation } from '../../shared/store'
import { omissions } from './model'
import type { Visit } from '../../shared/types'
const emit = defineEmits<{ inspect: [rows: Visit[], name: string]; atlas: [] }>()
const s = useInvestigation()
const loss = computed(() => omissions(s.query))
const mode = ref<'count' | 'rate'>('count')
const preview = ref('')
const ranking = computed(() => (mode.value === 'count' ? loss.value.byCount : loss.value.byRate))
const leader = computed(() => preview.value || ranking.value[0]?.name)
const fraction = (r: number | null) => (r === null ? '—' : (100 * r).toFixed(1) + '%')
const rankY = (i: number) => (100 * (i + 0.5)) / ranking.value.length
const rows = computed(() =>
  ranking.value.map((r) => {
    const left = loss.value.byCount.findIndex((p) => p.name === r.name)
    const right = loss.value.byRate.findIndex((p) => p.name === r.name)
    const y = rankY(left),
      end = rankY(right)
    return { ...r, left, right, path: 'M0 ' + y + 'C42 ' + y + ' 58 ' + end + ' 100 ' + end, place: y, end }
  }),
)
const top = computed(() => {
  const count = loss.value.byCount[0],
    rate = loss.value.byRate[0]
  if (loss.value.byCount.length < 2) return '当前只包含一人，无法做多人排名。'
  if (!count?.lost || !rate?.rate) return '这一范围内没有可计算的遗漏差异。'
  const names = (arr: (typeof rows.value)[number]['name'][]) => arr.map(shortName).join('、')
  return (
    '遗漏条数最多的是 ' +
    names(loss.value.byCount.filter((r) => r.lost === count.lost).map((r) => r.name)) +
    '，比例最高的是 ' +
    names(loss.value.byRate.filter((r) => r.rate === rate.rate).map((r) => r.name)) +
    '。'
  )
})
function select(r: (typeof rows.value)[number]) {
  if (r.missing.length) {
    emit('inspect', r.missing, r.name)
    preview.value = ''
  }
}
function locate() {
  const data = loss.value
  if (!data.tripIds.length) return
  s.change('在地图核查渔业方同批行程', {
    source: 'journalist',
    focus: null,
    lock: { source: 'FILAH', ids: data.tripIds },
    tab: 'trip',
    recordId: null,
    search: '',
    highlight: [],
    missing: false,
  })
  emit('atlas')
}
s.$onAction(({ name }) => {
  if (name === 'reset') {
    mode.value = 'count'
    preview.value = ''
  }
})
</script>
<template>
  <section class="study samples" id="sampling-room" aria-label="渔业方的遗漏量和遗漏率">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q4　/　渔业方的取样</div>
        <h2>谁的记录缺得最多？</h2>
      </div>
      <p v-if="loss.trips">
        <b>{{ top }}</b
        >先固定渔业方的 {{ loss.trips }} 次行程，再比较这些行程里的到访。
      </p>
    </header>
    <div class="story-columns" v-if="rows.length">
      <div class="story-items">
        <div v-if="rows.length > 1" class="story-line story-switch switches">
          <button data-rank-mode="count" @click="mode = 'count'" :aria-pressed="mode === 'count'">
            遗漏条数 ↓</button
          ><span>点击任一侧姓名核查到访</span
          ><button data-rank-mode="rate" @click="mode = 'rate'" :aria-pressed="mode === 'rate'">
            个人遗漏率 ↓
          </button>
        </div>
        <div class="bridge" :style="{ height: 'calc(var(--gap)*' + rows.length + ')' }">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <g v-for="r of rows" :key="r.name">
              <path :d="r.path" :class="{ leading: r.name === leader }" fill="none" />
              <path
                :d="r.path"
                class="target"
                fill="none"
                @mouseenter="preview = r.name"
                @mouseleave="preview = ''"
                @click="select(r)"
              />
            </g>
          </svg>
          <div
            v-for="r in rows"
            :key="r.name"
            :class="{ hot: r.name === leader, chosen: r.name === s.state.focus }"
          >
            <button
              class="left"
              :style="{ top: r.place + '%' }"
              :data-omission="r.name"
              :title="r.name + ' · 记者版 ' + r.after + ' 条，渔业方 ' + r.before + ' 条'"
              :disabled="!r.lost"
              @focus="preview = r.name"
              @blur="preview = ''"
              @mouseenter="preview = r.name"
              @mouseleave="preview = ''"
              @click="select(r)"
            >
              <span>{{ shortName(r.name) }}</span
              ><b>{{ r.lost }}</b
              ><i />
            </button>
            <button
              class="right"
              :style="{ top: r.end + '%' }"
              :aria-label="r.name + ' 遗漏率 ' + fraction(r.rate)"
              :disabled="!r.lost"
              @focus="preview = r.name"
              @blur="preview = ''"
              @mouseenter="preview = r.name"
              @mouseleave="preview = ''"
              @click="select(r)"
            >
              <i /><b>{{ fraction(r.rate) }}</b
              ><span
                >{{ shortName(r.name) }}<small>{{ r.lost }} / {{ r.after }}</small></span
              >
            </button>
          </div>
        </div>
        <p class="story-note">
          左侧按缺少的到访条数排序。右侧除以本人在这批行程中的记者版到访数。线只连同一个人，同值并列，基数为零不算比例。
        </p>
      </div>
      <div class="story-items">
        <h3>同一批行程</h3>
        <div class="figures">
          <span>{{ loss.before }}</span> <i>→</i> <span>{{ loss.after }}</span>
        </div>
        <p class="story-read">
          渔业方可见 {{ loss.before }} 条，记者版可见 {{ loss.after }} 条。差额 <b>{{ loss.lost }}</b> 条，占
          {{ fraction(loss.after ? loss.lost / loss.after : null) }}。
        </p>
        <p class="story-note">
          记者版当前共 {{ loss.all }} 条到访，另有 {{ loss.elsewhere }} 条属于样本外行程。这部分没有进入左图。
        </p>
        <button class="story-action" @click="locate">锁定这 {{ loss.trips }} 次行程，去地图核查 ↗</button>
      </div>
    </div>
    <p v-else class="story-empty">当前筛选或锁定下没有渔业方行程。可调整筛选后重试。</p>
  </section>
</template>
<style scoped>
.samples {
  padding-top: 28px;
}
.switches {
  justify-content: space-between;
  font-size: 12px;
  color: var(--book-muted);
}
.bridge {
  position: relative;
  --end: clamp(107px, 12vw, 191px);
  margin: 0 var(--end);
  --gap: clamp(56px, 7vh, 90px);
}
.bridge svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  stroke: var(--book-tide);
}
path {
  vector-effect: non-scaling-stroke;
  stroke-width: 1.7;
  opacity: 0.54;
}
path.leading {
  stroke: var(--book-action);
  stroke-width: 4;
  opacity: 0.9;
}
path.target {
  stroke: transparent;
  stroke-width: 14;
  cursor: pointer;
}
.bridge button {
  position: absolute;
  transform: translateY(-50%);
  width: var(--end);
  gap: 10px;
  color: var(--book-ink);
}
.left {
  right: 0;
  left: calc(-1 * var(--end));
  justify-content: flex-end;
}
.left span {
  margin-right: auto;
}
.right {
  left: 100%;
  justify-content: flex-start;
}
.right span {
  margin-left: auto;
  text-align: right;
}
.right small {
  display: block;
  font: 11px var(--book-mono);
}
.bridge i {
  height: 8px;
  width: 8px;
  border-radius: 50%;
  background: currentColor;
}
.left i {
  margin-right: -4px;
}
.right i {
  margin-left: -4px;
}
.bridge b {
  font:
    500 clamp(18px, 1.6vw, 26px) var(--book-nums, Georgia),
    serif;
}
.hot button {
  color: var(--book-action);
}
.hot i {
  outline: 1px solid currentColor;
  outline-offset: 3px;
}
.chosen button span {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.figures {
  font:
    italic 500 clamp(41px, 4vw, 68px) / 1.05 Georgia,
    serif;
  display: flex;
  align-items: center;
  color: var(--book-action);
  gap: 19px;
}
.figures i {
  font: 23px system-ui;
  color: var(--book-muted);
}
@media (max-width: 980px) {
  .bridge {
    --end: 123px;
  }
  .bridge button {
    font-size: 12px;
    gap: 6px;
  }
}
@media (max-width: 565px) {
  .bridge {
    --end: 99px;
  }
  .bridge b {
    font-size: 15px;
  }
  .bridge button {
    font-size: 10px;
    gap: 4px;
  }
  .bridge .right small {
    font-size: 9px;
  }
  .switches span {
    display: none;
  }
}
</style>
