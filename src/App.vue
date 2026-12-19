<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import {
  ArrowDown,
  ArrowUpRight,
  Sun,
  Moon,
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
import InvestigationScene from './shared/components/InvestigationScene.vue'
import SourceThreads from './shared/components/SourceThreads.vue'
import SeaField from './shared/components/SeaField.vue'
import type { Edition } from './features/activities/atlas'
import { signed } from './shared/labels'
import './shared/workbook.css'
import './shared/investigation.css'
import SourceMatrix from './features/sources/SourceMatrix.vue'
import RestoreSteps from './features/sources/RestoreSteps.vue'
import RulePlot from './features/sources/RulePlot.vue'
import PortraitStudy from './features/people/PortraitStudy.vue'
import VoiceStudy from './features/people/VoiceStudy.vue'
import RosterStudy from './features/people/RosterStudy.vue'

const store = useInvestigation()
const filters = ref<InstanceType<typeof FilterDialog>>()
const roster = ref<InstanceType<typeof RosterDialog>>()
const history = ref<InstanceType<typeof HistoryDialog>>()
const help = ref<InstanceType<typeof DialogFrame>>()
const edition = ref<Edition>(location.hash.includes('night') ? 'night' : 'paper')
const activity = ref<InstanceType<typeof ActivityTable>>()
const threads = ref<InstanceType<typeof SourceThreads>>()
const complete = computed(() => store.comparison.find((x) => x.source === 'journalist')!.rows)
const omitted = computed(() => complete.value.filter((x) => !x.in_TROUT && !x.in_FILAH))
const omittedNames = computed(() => [...new Set(omitted.value.map((r) => r.participant))])
const focusCount = computed(() => complete.value.filter((r) => r.participant === store.state.focus).length)
function jump(id: string) {
  nextTick(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
}
function launch() {
  activity.value?.openEdition(edition.value)
}
function openTrace() {
  jump('evidence-room')
}
const pickedRows = computed(() => store.records.filter((r) => store.marked(r.kind, r.id) === 'direct'))
function nextSelected() {
  const rows = pickedRows.value
  const idx = rows.findIndex((r) => r.id === store.selected?.id)
  if (rows.length) store.change('下一条高亮记录', { recordId: rows[(idx + 1) % rows.length].id })
}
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
      s.timeBrush[0].slice(5, 16) +
        ' 至 ' +
        s.timeBrush[1].slice(5, 16) +
        '（' +
        store.selection.brushed +
        ' 条到访）',
    )
  const range = s.missing || s.lock || store.filterCount ? '当前范围' : '本来源'
  const hidden = store.selection.hidden ? '，其中 ' + store.selection.hidden + ' 个在' + range + '不可见' : ''
  return '高亮 ' + parts.join(' · ') + hidden
})
</script>

<template>
  <div class="workbook" :data-skin="edition">
    <header class="book-mast">
      <div class="book-line">
        <button class="book-logo" @click="jump('origin')">
          <svg
            viewBox="0 0 40 40"
            width="35"
            height="35"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="16" />
            <path d="M20 0V8 M20 32V40 M0 20H8 M32 20H40" />
            <g transform="rotate(29 20 20)">
              <path d="M20 3L24 20 20 37 16 20Z" />
              <path d="M20 3L24 20H16Z" fill="var(--book-action)" stroke="none" />
            </g></svg
          >Oceanus
        </button>
        <nav aria-label="调查章节">
          <button @click="jump('origin')">材料来源</button>
          <button @click="jump('scores-room')">行业分差</button>
          <button @click="jump('restore-room')">补回证据</button>
          <button @click="jump('rules-room')">口径检验</button>
          <button @click="jump('traces-room')">活动比较</button>
          <button @click="launch" title="展开委员活动图谱">委员足迹</button>
          <button @click="jump('people-room')">个人画像</button>
          <button @click="jump('voices-room')">理由网络</button>
          <button @click="jump('rosters-room')">换人实验</button>
          <button @click="openTrace">原始证据</button>
        </nav>
        <div class="book-tools">
          <button
            class="quiet"
            :aria-label="edition === 'paper' ? '切换夜航' : '切换纸上海图'"
            :title="edition === 'paper' ? '切换夜航' : '切换纸上海图'"
            @click="edition = edition === 'paper' ? 'night' : 'paper'"
          >
            <Moon v-if="edition === 'paper'" /><Sun v-else />
          </button>
          <button class="quiet" title="使用说明" aria-label="使用说明" @click="help?.open()">
            <CircleHelp />
          </button>
          <button class="quiet" aria-label="重置" title="重置调查" @click="store.reset()">
            <RotateCcw />
          </button>
          <button class="quiet" title="历史与快照" aria-label="历史与快照" @click="history?.open(false)">
            <History />
          </button>
          <button class="quiet" title="保存快照" aria-label="保存快照" @click="history?.open(true)">
            <BookmarkPlus />
          </button>
          <button class="quiet book-filter" title="筛选条件" aria-label="筛选条件" @click="filters?.open()">
            <SlidersHorizontal /><span>筛选</span><b v-if="store.filterCount">{{ store.filterCount }}</b>
          </button>
          <button class="outline" :class="{ accent: store.simulation }" @click="roster?.open()">
            <Shuffle />{{ store.simulation ? '修改模拟' : '模拟换人' }}<ChevronDown :size="14" />
          </button>
        </div>
      </div>
    </header>
    <main>
      <InvestigationScene id="origin" class="opening" label="来源与成员关系">
        <template #background><SeaField :night="edition === 'night'" /></template>
        <div class="lead-copy">
          <div class="chapter-tag">调查手记　/　VAST 2025 · MC2</div>
          <h1>谁被<br />漏掉了<em>？</em></h1>
          <p v-if="store.state.focus">
            记者版中，<b>{{ store.state.focus }}</b> 有 {{ focusCount }} 条参与记录。{{
              sourceName[store.state.source]
            }}当前可见 {{ store.current.rows.filter((r) => r.participant === store.state.focus).length }} 条。
          </p>
          <p v-else-if="store.state.source !== 'journalist' && !store.state.missing">
            {{ sourceName[store.state.source] }}记录了
            <b>{{ store.current.rows.length }}</b> 条参与。与记者版对照，还有
            <b>{{ complete.length - store.current.rows.length }}</b> 条未出现，其中
            {{ omitted.length }} 条在两方材料中都找不到。
          </p>
          <p v-else-if="omitted.length">
            记者版的 {{ complete.length }} 条参与记录中，<b>{{ omitted.length }} 条</b
            >在两方材料里都没有出现。<template v-if="omittedNames.length === 1"
              >它们全部来自 <b>{{ omittedNames[0] }}</b
              >。</template
            ><template v-else>涉及 {{ omittedNames.length }} 位委员。</template>
          </p>
          <p v-else>
            {{ complete.length ? '所选记录都至少在一方出现。' : '当前条件下没有可见的委员参与记录。' }}
          </p>
          <div class="book-cta">
            <button v-if="omitted.length && !store.state.focus" @click="threads?.openBucket('journalist')">
              追查这 {{ omitted.length }} 条记录 <ArrowDown />
            </button>
            <button v-else @click="openTrace">核对原始记录 <ArrowDown /></button>
            <button @click="launch">进入活动图谱 <ArrowUpRight /></button>
          </div>
        </div>
        <SourceThreads ref="threads" @trace="openTrace" />
      </InvestigationScene>
      <div class="row active-filters" aria-label="当前调查范围">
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
        <button v-if="store.state.focus" class="tag" @click="store.focus(null)">
          {{ store.state.focus }} <X />
        </button>
        <button v-if="store.state.missing" class="tag" @click="store.change('退出补证', { missing: false })">
          记者补证 <X />
        </button>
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
      <InvestigationScene id="scores-room" class="chapter argument" label="两方的指控">
        <div class="chapter-copy">
          <div class="chapter-tag">01　/　材料对照</div>
          <h2>两份指控，<br />哪一方有据？</h2>
          <p>固定算法，比较四种来源。再固定来源，换一种计权方法。</p>
          <p class="pull-number">{{ signed(store.current.gap) }}</p>
          <p>{{ sourceName[store.state.source] }} · 旅游均分减渔业均分</p>
        </div>
        <SourceComparison />
        <SourceMatrix @trace="openTrace"/>
      </InvestigationScene>
      <RestoreSteps @trace="openTrace"/>
      <RulePlot @trace="openTrace"/>
      <InvestigationScene id="traces-room" class="chapter travel" label="行程与委员">
        <ActivityTable ref="activity" v-model:edition="edition" />
      </InvestigationScene>
      <PortraitStudy @trace="openTrace" @atlas="launch"/>
      <VoiceStudy @trace="openTrace"/>
      <RosterStudy @picker="roster?.open()" />
      <InvestigationScene id="evidence-room" class="chapter traces" label="个人与证据">
        <div class="chapter-copy">
          <div class="chapter-tag">06　/　证据回查</div>
          <h2>{{ store.selected?.person ?? '没有可见记录' }}</h2>
          <template v-if="pickedRows.length">
            <p>当前列表有 {{ store.records.length }} 条，其中 {{ pickedRows.length }} 条已高亮。</p>
            <button v-if="pickedRows.length > 1" class="book-link" @click="nextSelected">
              下一条高亮记录 <ArrowDown />
            </button>
          </template>
        </div>
        <RecordsView />
        <EvidencePanel />
      </InvestigationScene>
      <footer class="between book-footer">
        <span>第 4 组　/　Oceanus 合成数据　·　清洗版本 d60817f</span
        ><span>记录覆盖有限，态度分差不能直接证明决策偏袒。</span>
      </footer>
    </main>
  </div>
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
