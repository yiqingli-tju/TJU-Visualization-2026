<script setup lang="ts">
import { featureStops } from './features/sources/lead'
import { computed, nextTick, ref, shallowRef } from 'vue'
import { ArrowLeft, ArrowRight, X } from '@lucide/vue'
import { initialView, useInvestigation, type Snapshot, type View } from './shared/store'
import { getStances, getVisits } from './shared/data'
import { debateId } from './features/people/model'
import { trialRoster } from './features/people/rosters'

const s = useInvestigation()
const overviewLabels = ['指控', '补证', '口径', '活动', '画像', '取样', '原话', '换人']
const emit = defineEmits<{ jump: [section: string] }>()
const index = ref(-1)
const prior = shallowRef<Snapshot>()
let position = 0
interface Stop {
  question: string
  section: string
  hint: string
  patch: () => Partial<View>
}
const overview: Stop[] = [
  {
    question: 'Q1',
    section: 'scores-room',
    hint: '比较两方圆环。谁只在其中一份材料发言？',
    patch: () => ({ source: 'TROUT' }),
  },
  {
    question: 'Q3',
    section: 'restore-room',
    hint: '先补 Simone，再点 Carol 优先。两条线都跨零了吗？',
    patch: () => {
      const rs = getStances({ source: 'journalist', missingFrom: 'TROUT', members: ['Simone Kat'] })
      return {
        source: 'TROUT',
        restoreChart: 'curve',
        focus: 'Simone Kat',
        missing: true,
        recordId: rs[0].stance_id,
        highlight: rs.map((r) => ({ kind: 'stance', id: r.stance_id })),
      }
    },
  },
  {
    question: 'Q3',
    section: 'rules-room',
    hint: '看两枚菱形，只切换委员等权，比较分差方向。',
    patch: () => ({}),
  },
  {
    question: 'Q2',
    section: 'traces-room',
    hint: '核对 Tante 的两种时间覆盖，再进委员足迹查看会议。',
    patch: () => ({ focus: 'Tante Titan', activityMode: 'time' }),
  },
  {
    question: 'Q4',
    section: 'people-room',
    hint: 'Teddy 的评分没变。查看新增的旅游区到访和原始时间。',
    patch: () => {
      const rows = getVisits({ source: 'journalist', members: ['Teddy Goldstein'] }).filter(
        (r) => !r.in_TROUT && r.zone === 'tourism',
      )
      return {
        focus: 'Teddy Goldstein',
        tab: 'trip',
        recordId: rows[0].trip_id,
        profileBase: 'TROUT',
        highlight: rows.map((v) => ({ kind: 'visit', id: v.visit_id })),
      }
    },
  },
  {
    question: 'Q4',
    section: 'sampling-room',
    hint: '从条数读到比例。两种“最多”分别指谁？',
    patch: () => ({ source: 'FILAH' }),
  },
  {
    question: 'Q4',
    section: 'voices-room',
    hint: '第 7 场同一次辩论。点原话，核查两条相反评分。',
    patch: () => {
      const rows = getStances({ source: 'journalist' }).filter((r) => r.item_id === debateId)
      return {
        filters: { ...initialView().filters, topic: 'affordable_housing', meeting: 7 },
        recordId: rows[0].stance_id,
        highlight: rows.map((r) => ({ kind: 'stance', id: r.stance_id })),
      }
    },
  },
  {
    question: 'Q5',
    section: 'rosters-room',
    hint: '模拟 Teddy 换 Simone。切换计权，比较九种换法。',
    patch: () => ({ source: 'TROUT', roster: [...trialRoster] }),
  },
]
const feature = ref(false)
const stages = computed(() => (feature.value ? featureStops : overview))
const stepLabels = computed(() => (feature.value ? featureStops.map((x) => x.label) : overviewLabels))
function show(n: number) {
  if (!stages.value[n]) return
  const stage = stages.value[n]
  index.value = n
  s.hover(null)
  s.change('导览 ' + (n + 1) + ' · ' + stage.question + ' · ' + stage.hint, {
    ...initialView(),
    ...stage.patch(),
  })
  emit('jump', stage.section)
}
function start(withFeature = false, step = 0) {
  feature.value = withFeature
  if (!prior.value) {
    prior.value = s.capture('导览前的调查')
    position = window.scrollY
  }
  show(step)
}
function end(restore: boolean) {
  const snapshot = prior.value
  prior.value = undefined
  index.value = -1
  if (restore && snapshot) {
    s.restore(snapshot)
    nextTick(() => window.scrollTo({ top: position, behavior: 'instant' }))
  }
}
s.$onAction(({ name, after }) => {
  if (['restore', 'reset', 'rewind'].includes(name))
    after(() => {
      index.value = -1
      prior.value = undefined
    })
})
defineExpose({ start })
</script>
<template>
  <Teleport v-if="index >= 0" :key="String(feature)" to="#feature-rail" :disabled="!feature">
    <aside class="tour" :class="{ spotlight: feature }" aria-label="调查导览">
      <div class="tour-content">
        <div data-testid="guide-step" aria-live="polite">
          <b>{{ index + 1 }} / {{ stages.length }}　{{ stages[index].question }}</b
          >　{{ stages[index].hint }}
        </div>
        <nav aria-label="切换调查线索">
          <button :disabled="!index" aria-label="上一条线索" @click="show(index - 1)"><ArrowLeft /></button>
          <button
            v-for="(stage, n) in stages"
            :key="n"
            :aria-label="'导览第 ' + (n + 1) + ' 步 · ' + stage.question + ' ' + stepLabels[n]"
            :title="stage.hint"
            :data-guide-index="n"
            :aria-current="index === n ? 'step' : undefined"
            @click="n === index ? emit('jump', stage.section) : show(n)"
          >
            <span>{{ stepLabels[n] }}</span>
          </button>
          <button
            data-guide-next
            :disabled="index === stages.length - 1"
            aria-label="下一条线索"
            @click="show(index + 1)"
          >
            <ArrowRight />
          </button>
        </nav>
        <div class="tour-actions">
          <button data-guide-locate @click="emit('jump', stages[index].section)">定位本步</button>
          <button data-guide-back @click="end(true)">返回原调查</button>
          <button @click="end(false)" aria-label="保留当前状态并结束导览">留在此步 <X /></button>
        </div>
      </div>
    </aside>
  </Teleport>
</template>
<style scoped>
.tour {
  position: fixed;
  z-index: 8;
  bottom: 0;
  inset-inline: 0;
  background: var(--book-ink);
  color: var(--book-bg);
  font-size: 13px;
}
.tour-content,
.tour-actions,
nav {
  display: flex;
  align-items: center;
}
.tour-content {
  width: min(94%, 1590px);
  margin: auto;
  min-height: 58px;
  flex-wrap: wrap;
  gap: 4px 24px;
  justify-content: space-between;
  padding: 8px 0;
}
.tour-actions {
  gap: 18px;
}
.tour b {
  font: 620 13px var(--book-mono);
}
nav button {
  min-width: 21px;
  min-height: 28px;
}
nav button span {
  font-size: 12px;
  opacity: 0.72;
  padding: 4px 7px;
}
nav [aria-current] span {
  opacity: 1;
  text-decoration: underline;
  text-underline-offset: 5px;
  font-weight: 700;
}
.tour button:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.tour button {
  min-height: 30px;
}
.tour button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 1px;
}
@media (max-width: 1240px) {
  .tour-content {
    justify-content: center;
    font-size: 12px;
    gap: 2px 14px;
  }
  .tour-actions {
    gap: 11px;
  }
  nav button span {
    font-size: 11px;
    padding: 4px;
  }
}
@media (max-width: 1050px) {
  .tour-content > div:first-child {
    width: 100%;
    text-align: center;
  }
  .tour-content {
    padding: 6px 0;
  }
}
@media (max-width: 670px) {
  .tour-content {
    font-size: 11px;
  }
  .tour-actions {
    flex: 1 0 100%;
    justify-content: center;
  }
  .tour b {
    font-size: 11px;
  }
  nav button span {
    font-size: 11px;
    padding: 3px;
  }
}
@media (max-height: 500px) {
  .tour-content > div:first-child {
    display: none;
  }
  .tour-content {
    padding: 0;
    min-height: 34px;
  }
}
:global(.workbook:has(.tour)) {
  padding-bottom: 148px;
}
:global(html:has(.tour)) {
  scroll-padding-bottom: 134px;
}
:global(.workbook:has(.tour) .study) {
  padding-block: clamp(18px, 2.5vh, 35px);
}
:global(.workbook:has(.tour) .story-head) {
  margin-bottom: 17px;
}
:global(.workbook:has(.tour) .twins) {
  padding-top: 12px;
  margin-top: 14px;
}
:global(.workbook:has(.tour) .curve) {
  --h: clamp(160px, 23vh, 257px);
  --leg: 101px;
}
:global(.workbook:has(.tour) .constellation svg) {
  max-height: 254px;
}
:global(.workbook:has(.tour) .chapters .shortcut[aria-current]) {
  font-weight: 650;
}
#feature-rail .spotlight {
  position: static;
  background: none;
  color: var(--book-ink);
}
#feature-rail .spotlight .tour-content {
  display: grid;
  width: 100%;
  grid-template-columns: max-content auto;
  align-items: center;
  justify-content: space-between;
  gap: 1px 14px;
  padding: 6px 0;
  font-size: 12px;
}
#feature-rail .spotlight nav {
  gap: 3px;
  flex: auto;
  overflow: visible;
}
#feature-rail .spotlight .tour-content > div:first-child {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  grid-column: 1/-1;
  text-align: left;
}
#feature-rail .spotlight .tour-content > div:first-child b {
  color: var(--book-action);
  white-space: nowrap;
}
#feature-rail .spotlight .tour-actions {
  gap: 14px;
}
#feature-rail .spotlight .tour-actions button {
  font-size: 12px;
  min-height: 27px;
}
#feature-rail .spotlight nav button span {
  font-size: 12px;
  opacity: 0.9;
}
#feature-rail .spotlight nav button[aria-current] {
  color: var(--book-action);
}
#feature-rail .spotlight nav button[aria-current] span {
  font-weight: bold;
}
#feature-rail .spotlight nav button:first-child,
#feature-rail .spotlight nav button:last-child {
  color: var(--book-action);
}
@media (max-width: 1270px) {
  #feature-rail .spotlight nav button span {
    padding-inline: 4px;
  }
  #feature-rail .spotlight .tour-actions {
    gap: 10px;
  }
  #feature-rail .spotlight [data-guide-locate] {
    display: none;
  }
}
@media (max-width: 670px) {
  #feature-rail .spotlight .tour-content {
    display: flex;
    gap: 0 12px;
    justify-content: center;
    flex-wrap: wrap;
    font-size: 11px;
    line-height: 1.45;
  }
  #feature-rail .spotlight .tour-content > div:first-child {
    gap: 5px;
  }
  #feature-rail .spotlight nav {
    justify-content: space-between;
  }
  #feature-rail .spotlight nav button span {
    font-size: 11px;
    padding-inline: 2px;
  }
  #feature-rail .spotlight .tour-actions {
    justify-content: space-between;
  }
  #feature-rail .spotlight [data-guide-locate] {
    display: inline-flex;
  }
}
</style>
