<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Waves,
  History,
  RotateCcw,
  BookmarkPlus,
  SlidersHorizontal,
  X,
  Shuffle,
  ChevronDown,
  CircleHelp,
  LockKeyhole,
  Highlighter,
} from '@lucide/vue'
import { useInvestigation } from './shared/store'
import { shortName, sourceName, topicName } from './shared/labels'
import SourceComparison from './features/sources/SourceComparison.vue'
import ActivityTable from './features/activities/ActivityTable.vue'
import RecordsView from './features/people/RecordsView.vue'
import RosterDialog from './features/people/RosterDialog.vue'
import EvidencePanel from './shared/components/EvidencePanel.vue'
import FilterDialog from './shared/components/FilterDialog.vue'
import HistoryDialog from './shared/components/HistoryDialog.vue'
import DialogFrame from './shared/components/DialogFrame.vue'

const store = useInvestigation()
const filters = ref<InstanceType<typeof FilterDialog>>()
const roster = ref<InstanceType<typeof RosterDialog>>()
const history = ref<InstanceType<typeof HistoryDialog>>()
const help = ref<InstanceType<typeof DialogFrame>>()
const scope = computed(() => {
  const f = store.state.filters
  return [
    f.members.map(shortName).join('、'),
    f.topic && topicName[f.topic],
    f.meeting && '第 ' + f.meeting + ' 场',
    f.from && '从 ' + f.from,
    f.to && '至 ' + f.to,
    f.place && '地点 ' + f.place,
  ]
    .filter(Boolean)
    .join('　')
})
const selectionLabel = computed(() => {
  const s = store.state
  const parts = []
  if (s.highlight.length) parts.push(s.highlight.length + ' 个对象')
  if (s.timeBrush)
    parts.push(
      s.timeBrush[0].slice(5, 16) + ' 至 ' + s.timeBrush[1].slice(5, 16) + '（' + store.selection.brushed + ' 条到访）',
    )
  const range = s.missing || s.lock || store.filterCount ? '当前范围' : '本来源'
  const hidden = store.selection.hidden ? '，其中 ' + store.selection.hidden + ' 个在' + range + '不可见' : ''
  return '高亮 ' + parts.join(' · ') + hidden
})
</script>

<template>
  <header class="mast">
    <div class="container mast-body">
      <div class="row brand">
        <span class="logo"><Waves :size="23" /></span>Oceanus<span class="brand-sub">委员会调查台</span>
      </div>
      <div class="row tools">
        <button class="quiet" title="使用说明" aria-label="使用说明" @click="help?.open()">
          <CircleHelp />
        </button>
        <button class="quiet" aria-label="重置" title="重置调查" @click="store.reset()">
          <RotateCcw />重置
        </button>
        <button class="quiet" @click="history?.open(false)"><History />历史与快照</button>
        <button class="primary" @click="history?.open(true)"><BookmarkPlus />保存快照</button>
      </div>
    </div>
  </header>
  <main class="container">
    <div class="titlebar between">
      <div>
        <div class="eyebrow">VAST CHALLENGE 2025　/　MC2</div>
        <h1>谁被漏掉了？</h1>
      </div>
      <div class="row actions">
        <button class="outline" @click="filters?.open()">
          <SlidersHorizontal />筛选条件 <b v-if="store.filterCount">{{ store.filterCount }}</b>
        </button>
        <button class="outline" :class="{ accent: store.simulation }" @click="roster?.open()">
          <Shuffle />{{ store.simulation ? '修改模拟' : '模拟换人' }}<ChevronDown :size="14" />
        </button>
      </div>
    </div>
    <div class="source-strip" aria-label="材料来源">
      <button
        v-for="r in store.comparison"
        :key="r.source"
        class="source-button"
        :data-source="r.source"
        :aria-pressed="store.state.source === r.source"
        @click="store.chooseSource(r.source)"
      >
        <span
          >{{ sourceName[r.source]
          }}<small v-if="['TROUT', 'FILAH'].includes(r.source)"> {{ r.source }}</small></span
        >
        <b>{{ r.rows.length }}</b>
      </button>
      <span class="source-unit">委员参与记录（条）</span>
    </div>
    <div
      v-if="scope || store.state.lock || store.state.roster || store.selection.active"
      class="row active-filters"
    >
      <button v-if="scope" class="tag" @click="filters?.open()">{{ scope }}<SlidersHorizontal /></button>
      <button v-if="store.state.lock" class="tag" @click="store.toggleLock()">
        <LockKeyhole />已锁定{{ sourceName[store.state.lock.source] }}
        {{ store.state.lock.ids.length }} 次行程<X />
      </button>
      <button v-if="store.state.roster" class="tag amber" @click="store.setRoster(null)">
        模拟名单　{{ store.state.roster.map(shortName).join('、') }}　退出<X />
      </button>
      <button
        v-if="store.selection.active"
        class="tag slate"
        data-testid="selection-chip"
        title="高亮只标记对象，不改变统计样本。点击清除"
        @click="store.clearSelection()"
      >
        <Highlighter />{{ selectionLabel }}<X />
      </button>
    </div>
    <div class="overview">
      <SourceComparison />
      <ActivityTable />
    </div>
    <div class="drill">
      <RecordsView />
      <EvidencePanel />
    </div>
    <footer class="between">
      <span>第 4 组　/　Oceanus 合成数据　·　清洗版本 d60817f</span
      ><span>记录覆盖有限，态度分差不能直接证明决策偏袒。</span>
    </footer>
  </main>
  <FilterDialog ref="filters" />
  <RosterDialog ref="roster" />
  <HistoryDialog ref="history" />
  <DialogFrame ref="help" title="如何核对一条线索">
    <section class="guide">
      <h3>先选材料</h3>
      <p>
        旅游方 TROUT 指责委员会偏向渔业，渔业方 FILAH 则质疑旅游业受到优待。双方并集按关系 ID
        去重。记者版还包含额外记录，覆盖更广，仍可能有遗漏。
      </p>
      <h3>查看委员与证据</h3>
      <p>
        点击委员行，明细定位到这个人，整体分差不变。需要缩小统计范围时用“筛选条件”。会议与行程分开筛选，只有第
        13、15 场有日期线索。
      </p>
      <h3>试一次固定样本对比</h3>
      <p>
        重置后选渔业方，点击“锁定行程”，再切到记者版。留意相同的 189
        次行程能看到多少地点。锁定的集合与新材料取交集，解除锁定可重新查看全量。
      </p>
      <h3>试一次换人</h3>
      <p>
        以旅游方的三名委员为参照，在记者版中换入
        Simone。模拟只改变假设名单，保留真实来源。切换计权方式，检查判断是否稳定。
      </p>
      <h3>复现结果</h3>
      <p>
        保存快照可记录筛选、名单、证据 ID 和操作路径。快照保存在当前浏览器，换电脑前可导出
        JSON，使用相同数据版本导入。
      </p>
    </section>
  </DialogFrame>
</template>
