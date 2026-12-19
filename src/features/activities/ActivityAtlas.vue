<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  CircleHelp,
  History,
  LockKeyhole,
  LockKeyholeOpen,
  Map,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Waves,
  X,
} from '@lucide/vue'
import { sourceName, shortName, topicName } from '../../shared/labels'
import { getEvidence } from '../../shared/data'
import FilterDialog from '../../shared/components/FilterDialog.vue'
import HistoryDialog from '../../shared/components/HistoryDialog.vue'
import DialogFrame from '../../shared/components/DialogFrame.vue'
import { provideAtlas, type Mode } from './atlas'
import OceanMap from './OceanMap.vue'
import Inspector from './Inspector.vue'
import Timeline from './Timeline.vue'
import Meetings from './Meetings.vue'
import './atlas.css'

const props = defineProps<{ start: Mode }>()
const emit = defineEmits<{ close: [] }>()
const a = provideAtlas(props.start)
const store = a.store
const dialog = ref<HTMLDialogElement>()
const filters = ref<InstanceType<typeof FilterDialog>>()
const historyPopup = ref<InstanceType<typeof HistoryDialog>>()
const help = ref<InstanceType<typeof DialogFrame>>()
const options = ['TROUT', 'FILAH', 'union'] as const
const modes = [
  { key: 'map', name: '出行地图', icon: Map },
  { key: 'meetings', name: '会议与时间', icon: ChartNoAxesCombined },
  { key: 'compare', name: '遗漏对照', icon: ArrowLeftRight },
] as const
const criterion = computed(() => {
  const f = a.state.filters
  return [
    f.members.map(shortName).join('、'),
    f.topic && topicName[f.topic],
    f.meeting ? '第 ' + f.meeting + ' 场' : '',
    f.from && '自 ' + f.from,
    f.to && '至 ' + f.to,
    f.place && getEvidence('place', f.place)?.name,
  ]
    .filter(Boolean)
    .join(' · ')
})
const comparisonHint = computed(() => {
  const source = a.reference
  const count = a.state.lock?.source === source ? a.state.lock.ids.length : a.referenceTrips(source).length
  return '固定' + sourceName[source] + '的 ' + count + ' 次行程，与记者版对照'
})
onMounted(() => {
  dialog.value?.showModal()
  dialog.value?.focus()
})
watch(
  () => a.mode,
  () => dialog.value?.scrollTo({ top: 0 }),
)
function close() {
  a.clearHover()
  emit('close')
}
</script>

<template>
  <dialog ref="dialog" aria-label="委员活动图谱" class="oa" @close="close">
    <div class="oa-header">
      <div class="oa-bound oa-hrow">
        <div class="oa-brand">
          <i><Waves /></i>Oceanus<span>委员活动</span>
        </div>
        <nav aria-label="分析视角">
          <button
            v-for="v in modes"
            :key="v.key"
            :aria-pressed="a.mode === v.key"
            :title="v.key === 'compare' ? comparisonHint : undefined"
            @click="a.show(v.key)"
          >
            <component :is="v.icon" />{{ v.name }}
          </button>
        </nav>
        <div class="oa-tools">
          <button class="oa-icon" title="操作说明" aria-label="操作说明" @click="help?.open()">
            <CircleHelp />
          </button>
          <button class="oa-icon" title="重置调查" aria-label="重置调查" @click="store.reset()">
            <RotateCcw />
          </button>
          <button
            class="oa-icon"
            title="历史与快照"
            aria-label="历史与快照"
            @click="historyPopup?.open(false)"
          >
            <History />
          </button>
          <button
            class="oa-exit"
            aria-label="返回工作台"
            title="收起图谱，保留当前调查"
            @click="dialog?.close()"
          >
            <Minimize2 /> <span>返回工作台</span>
          </button>
        </div>
      </div>
    </div>
    <div class="oa-bound oa-body">
      <div class="oa-toolbar">
        <div class="oa-sources">
          <b>{{ a.compare ? '对照基准' : '材料来源' }}</b>
          <div class="oa-seg" :aria-label="a.compare ? '对照基准' : '材料来源'">
            <button
              v-for="s in options"
              :key="s"
              :aria-pressed="(a.compare ? a.comparisonSource : a.state.source) === s"
              @click="a.compare ? a.startComparison(s) : a.selectSource(s)"
            >
              {{ sourceName[s] }}<small v-if="s !== 'union'">{{ s }}</small>
            </button>
            <button
              v-if="!a.compare"
              :aria-pressed="a.state.source === 'journalist'"
              @click="a.selectSource('journalist')"
            >
              记者版
            </button>
          </div>
          <b v-if="a.compare" class="oa-versus"><ArrowLeftRight />记者版</b>
        </div>
        <div class="oa-tools">
          <button
            class="oa-secondary"
            :class="{ on: a.state.lock }"
            :disabled="!a.state.lock && !store.summary.trips"
            :aria-label="a.state.lock ? '解除锁定' : '锁定行程'"
            :title="a.state.lock ? '解除锁定，保留记者版或当前来源' : '固定当前行程 ID，切换来源后取交集'"
            @click="a.lock()"
          >
            <LockKeyhole v-if="a.state.lock" /><LockKeyholeOpen v-else />
            <template v-if="a.state.lock"
              >已锁定{{ sourceName[a.state.lock.source] }} {{ a.state.lock.ids.length }} 次 <X :size="13"
            /></template>
            <template v-else>锁定行程</template>
          </button>
          <button class="oa-secondary" :class="{ on: store.filterCount }" @click="filters?.open()">
            <SlidersHorizontal />筛选{{ store.filterCount ? ' · ' + store.filterCount : '' }}
          </button>
        </div>
      </div>
      <div
        v-if="a.notice || criterion || a.focus || a.selected.length || a.state.missing || a.state.roster"
        class="oa-pins"
      >
        <button v-if="criterion" @click="filters?.open()">{{ criterion }}<SlidersHorizontal /></button>
        <button v-if="a.state.missing" @click="store.change('返回原来源', { missing: false })">
          仅看记者新增<X />
        </button>
        <button v-if="a.focus" @click="a.selectPerson(a.focus)">聚焦 {{ a.focus }}<X /></button>
        <button v-if="a.selected.length" @click="a.clearHighlight()" aria-label="清除对象高亮">
          高亮 {{ a.selected.length }} 个对象{{
            store.selection.hidden ? ' · ' + store.selection.hidden + ' 个不可见' : ''
          }}<X />
        </button>
        <button v-if="a.state.roster" @click="store.setRoster(null)">
          模拟名单 {{ a.state.roster.map(shortName).join('、') }} · 总量仍按真实记录 <X />
        </button>
        <span v-if="a.notice" role="status">{{ a.notice }}</span>
      </div>
      <Meetings v-if="a.mode === 'meetings'" :key="a.resetIndex" />
      <template v-else>
        <div class="oa-split oa-surface">
          <OceanMap :key="'map' + a.resetIndex" />
          <Inspector :key="'side' + a.resetIndex" />
        </div>
        <Timeline :key="'time' + a.resetIndex" />
      </template>
      <div class="oa-fineprint">
        <span>VAST 2025　/　MC2　·　Q2</span>
        <span>{{
          a.mode === 'meetings'
            ? '表态分差反映材料中的评分。仅两场会议有日期，无法直接换算开会时长。'
            : '合成数据 · 地名与坐标来自记者版。行程记录可能不完整，图中连线仅表示同程关联。'
        }}</span>
      </div>
    </div>
    <FilterDialog ref="filters" />
    <HistoryDialog ref="historyPopup" />
    <DialogFrame ref="help" title="如何阅读活动图谱">
      <section class="guide">
        <h3>谁去了哪里？</h3>
        <p>
          圆的面积表示到访数，小圆保留最小可点尺寸。地点按最近城市汇总，两座城市之间的线越粗，同时出现这两座城市的行程越多。点城市找地点，再查单次行程。引线指向地点原坐标。地点名可能来自记者补全或按坐标生成。
        </p>
        <h3>出行与参会是否一致？</h3>
        <p>
          点时间线的人名聚焦，点柱子查行程。拖选一段时间只高亮到访，筛选才会改变统计样本。会议按场次排列，行程日期与地点不会筛掉会议。切换到“会议与时间”比较参与次数和出行区间。
        </p>
        <h3>同一批行程里漏了什么？</h3>
        <p>
          “遗漏对照”在当前筛选下锁定基准方的行程，并切到记者版。默认使用渔业方，选择其他基准会重新锁定。左右拖动地图分隔线看两份材料。切走后仍保留锁定，可点锁形按钮解除。
        </p>
        <h3>回到工作台</h3>
        <p>
          收起图谱后，选择、筛选与口径会保留。可用“历史与快照”保存调查步骤。重置会清除所有筛选和选择，已保存快照不受影响。
        </p>
      </section>
    </DialogFrame>
  </dialog>
</template>
