<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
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
import { useExpansion } from './features/soundings/useExpansion'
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
import SoundingMark from './shared/components/SoundingMark.vue'
import Soundings from './features/soundings/Soundings.vue'
import type { Edition } from './features/activities/atlas'
import './shared/workbook.css'
import './shared/investigation.css'
import './shared/soundings.css'
import './shared/console.css'
import RestoreSteps from './features/sources/RestoreSteps.vue'
import EventAlignment from './features/sources/EventAlignment.vue'
import RulePlot from './features/sources/RulePlot.vue'
import PortraitStudy from './features/people/PortraitStudy.vue'
import VoiceStudy from './features/people/VoiceStudy.vue'
import RosterStudy from './features/people/RosterStudy.vue'

import { leadCount } from './features/sources/lead'
import InvestigationTour from './InvestigationTour.vue'
const tour = ref<InstanceType<typeof InvestigationTour>>()
const store = useInvestigation()
const filters = ref<InstanceType<typeof FilterDialog>>()
const roster = ref<InstanceType<typeof RosterDialog>>()
const history = ref<InstanceType<typeof HistoryDialog>>()
const help = ref<InstanceType<typeof DialogFrame>>()
const edition = ref<Edition>(location.hash.includes('paper') ? 'paper' : 'night')
const activity = ref<InstanceType<typeof ActivityTable>>()
const threads = ref<InstanceType<typeof SourceThreads>>()
const complete = computed(() => store.comparison.find((x) => x.source === 'journalist')!.rows)
const omitted = computed(() => complete.value.filter((x) => !x.in_TROUT && !x.in_FILAH))
const omittedNames = computed(() => [...new Set(omitted.value.map((r) => r.participant))])
const focusCount = computed(() => complete.value.filter((r) => r.participant === store.state.focus).length)
const {
  host,
  tool: activeTool,
  theme,
  amount,
  resizing,
  small,
  expand: jump,
  back,
  begin,
  resize,
  end,
  adjust,
  startPull,
  movePull,
  finishPull,
  suppress,
} = useExpansion()
watch(activeTool, (next, previous) => {
  if (previous === 'atlas' && next !== 'atlas' && location.hash.startsWith('#activities'))
    window.history.replaceState(window.history.state, '', location.pathname + location.search)
})
function escapeTool(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]:not(.docked)'))
    back()
}
onMounted(() => window.addEventListener('keydown', escapeTool))
onUnmounted(() => window.removeEventListener('keydown', escapeTool))
function startLink() {
  const [, mode] = location.hash.split('/')
  if (location.hash.startsWith('#activities')) {
    jump('atlas')
  } else if (location.hash === '#desk') {
    jump('desk')
  } else if (location.hash === '#weekly' || location.hash === '#weekly/night') {
    if (mode === 'night') edition.value = 'night'
    openWeekly()
  } else if (location.hash === '#simone') {
    tour.value?.start(true)
  }
}
function openWeekly() {
  store.change('打开每周到访螺旋', {
    alignmentLayout: 'week',
    alignmentKind: 'visit',
    weekSubset: 'all',
    weekDate: undefined,
  })
  jump('alignment-room')
}
onMounted(() => {
  startLink()
  window.addEventListener('hashchange', startLink)
})
onUnmounted(() => window.removeEventListener('hashchange', startLink))
function launch() {
  jump('atlas')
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
  <div class="workbook instrument" :data-skin="edition" :data-tool="activeTool">
    <header class="book-mast">
      <div class="book-line">
        <button class="book-logo" aria-label="返回联动工作台" @click="jump('desk')">
          <SoundingMark /><span>OCEANUS</span>
        </button>
        <span class="gesture-cue">横拖日历与表态　·　上提来源　·　拖动补证刻度</span>
        <div id="feature-rail"></div>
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
          <button
            class="outline"
            :aria-label="store.simulation ? '修改模拟' : '模拟换人'"
            :class="{ accent: store.simulation }"
            @click="roster?.open()"
          >
            <Shuffle /><span>{{ store.simulation ? '修改模拟' : '模拟换人' }}</span
            ><ChevronDown :size="14" />
          </button>
        </div>
      </div>
    </header>
    <main
      ref="host"
      class="instrument-body"
      @pointerdown.capture="startPull"
      @pointermove.capture="movePull"
      @pointerup.capture="finishPull"
      @pointercancel.capture="finishPull"
      @lostpointercapture="finishPull"
      @click.capture="suppress"
      :style="theme"
      :class="{ resizing, vertical: small }"
    >
      <div class="desk-window">
        <Soundings
          :detail-open="activeTool === 'site'"
          :night="edition === 'night'"
          @jump="jump"
          @atlas="launch"
          @filter="filters?.open()"
          @roster="roster?.open()"
        />
      </div>
      <aside class="analysis-focus" :inert="amount === 0" aria-label="证据细查">
        <button
          class="depth-grip"
          aria-label="拖动调节细查范围"
          @pointerdown="begin"
          @pointermove="resize"
          @pointerup="end"
          @pointercancel="end"
          @lostpointercapture="end"
          @keydown.left.prevent="adjust(0.04)"
          @keydown.right.prevent="adjust(-0.04)"
          @keydown.up.prevent="adjust(0.04)"
          @keydown.down.prevent="adjust(-0.04)"
          @dblclick="jump('desk')"
        >
          <i />
        </button>
        <div class="dock-paper">
          <div class="tool-nav">
            <button @click="back">← 收回</button>
            <button @click="jump('desk')" aria-label="收起细查"><X /></button>
          </div>
          <div id="local-proof" v-show="activeTool === 'site'"></div>
          <div class="tool-surface" :key="activeTool">
            <InvestigationScene
              v-if="activeTool === 'origin'"
              id="origin"
              class="opening"
              label="来源与成员关系"
            >
              <div class="lead-copy">
                <div class="chapter-tag">调查手记　/　VAST 2025 · MC2</div>
                <h1>谁被漏掉了<em>？</em></h1>
                <p v-if="store.state.focus">
                  记者版中，<b>{{ store.state.focus }}</b> 有 {{ focusCount }} 条参与记录。{{
                    sourceName[store.state.source]
                  }}当前可见
                  {{ store.current.rows.filter((r) => r.participant === store.state.focus).length }} 条。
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
                  <button
                    v-if="omitted.length && !store.state.focus"
                    @click="threads?.openBucket('journalist')"
                  >
                    追查这 {{ omitted.length }} 条记录 <ArrowDown />
                  </button>
                  <button v-else @click="openTrace">核对原始记录 <ArrowDown /></button>
                  <button
                    data-guide-start
                    title="每一步加载独立案例，可随时恢复原调查"
                    @click="tour?.start()"
                  >
                    8 步调查导览 <ArrowUpRight />
                  </button>
                </div>
                <div class="features-launch">
                  <button class="feature-lead" data-feature-start @click="tour?.start(true)">
                    <span>从 {{ leadCount }} 条追到一句话</span><ArrowUpRight :size="15" />
                  </button>
                  <button data-week-start @click="openWeekly">到访周螺旋 <ArrowUpRight :size="15" /></button>
                  <button @click="launch">进入活动图谱 <ArrowUpRight :size="15" /></button>
                </div>
              </div>
              <SourceThreads ref="threads" @trace="openTrace" />
            </InvestigationScene>
            <div
              v-if="!['desk', 'site', 'origin', 'atlas'].includes(activeTool)"
              class="row active-filters"
              aria-label="当前调查范围"
            >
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
              <button
                v-if="store.state.missing"
                class="tag"
                @click="store.change('退出补证', { missing: false })"
              >
                记者补证 <X />
              </button>
              <button v-if="scope" class="tag" @click="filters?.open()">
                {{ scope }}<SlidersHorizontal />
              </button>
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
            <SourceComparison
              v-if="activeTool === 'scores-room'"
              @trace="openTrace"
              @restore="jump('restore-room')"
            />
            <RestoreSteps
              v-if="activeTool === 'restore-room'"
              @trace="openTrace"
              @rules="jump('rules-room')"
              @align="jump('alignment-room')"
            />
            <EventAlignment
              v-if="activeTool === 'alignment-room'"
              @desk="jump('desk')"
              @trace="openTrace"
              @map="launch"
              @relations="jump('voices-room')"
            />
            <RulePlot v-if="activeTool === 'rules-room'" @trace="openTrace" />
            <PortraitStudy
              v-if="activeTool === 'people-room' || activeTool === 'sampling-room'"
              :sampling="activeTool === 'sampling-room'"
              @trace="openTrace"
              @atlas="launch"
              @sample="jump('sampling-room')"
              @voices="jump('voices-room')"
            />
            <VoiceStudy
              v-if="activeTool === 'voices-room'"
              @trace="openTrace"
              @align="jump('alignment-room')"
            />
            <RosterStudy v-if="activeTool === 'rosters-room'" @picker="roster?.open()" />
            <InvestigationScene
              v-if="activeTool === 'evidence-room'"
              id="evidence-room"
              class="chapter traces"
              label="个人与证据"
            >
              <div class="chapter-copy">
                <div class="chapter-tag">核查　/　原始证据</div>
                <h2>{{ store.selected?.person ?? '没有可见记录' }}</h2>
                <template v-if="pickedRows.length">
                  <p>当前列表有 {{ store.records.length }} 条，其中 {{ pickedRows.length }} 条已高亮。</p>
                  <button v-if="pickedRows.length > 1" class="book-link" @click="nextSelected">
                    下一条高亮记录 <ArrowDown />
                  </button>
                </template>
              </div>
              <RecordsView />
              <EvidencePanel @desk="jump('desk')" />
            </InvestigationScene>
          </div>
          <InvestigationScene
            v-show="activeTool === 'traces-room' || activeTool === 'atlas'"
            :class="{ embedding: activeTool === 'atlas' }"
            id="traces-room"
            class="chapter travel"
            label="行程与委员"
          >
            <ActivityTable
              ref="activity"
              :embedded="activeTool === 'atlas'"
              @atlas="jump('atlas')"
              v-model:edition="edition"
              @desk="jump('desk')"
            />
          </InvestigationScene>
        </div>
      </aside>
    </main>
    <InvestigationTour ref="tour" @jump="jump" />
  </div>
  <FilterDialog ref="filters" />
  <RosterDialog ref="roster" @open-all="jump('rosters-room')" />
  <HistoryDialog ref="history" />
  <DialogFrame ref="help" title="如何核对一条线索">
    <section class="guide">
      <h3>直接在工作台查人、地点与收录</h3>
      <p>
        点人名换委员，点日期查行程。沿时间轴横拖定位同刻记录，向上拖「上提来源」拉开三层，松手保留当前间距，按住一方可暂时只看这一份。引线对应地点与时刻，灰线是赛题路网，均不能用来还原行驶路线。点地点名查看原始
        ID 和同地到访。
      </p>
      <p>
        首页以记者版为对照，沿用明确筛选、补证范围和行程锁定。选中时刻只高亮这一组记录。在右侧表态图按场次核对同一个人，拖动右上补证刻度，沿场次和场内记录
        ID
        依次重算。曲线上的白点表示分差跨零，改变补回顺序可能改变跨零位置。拖图名可调出细节，拖边缘可改变宽度。点左上角
        Oceanus 可返回工作台。
      </p>
      <h3>先选材料</h3>
      <p>
        「材料来源」提供「8
        步调查导览」为每个问题加载一组独立条件。中途可以照常选人、切换规则。点「返回原调查」恢复导览前的分析状态，点「留在此步」保留当前状态。「重置」或恢复其他快照会结束导览。分享请导出操作快照。
      </p>
      <p>
        旅游方 TROUT 指责委员会偏向渔业，渔业方 FILAH 则质疑旅游业受到优待。双方并集按关系 ID
        去重。记者版还包含额外记录，覆盖更广，仍可能有遗漏。
      </p>
      <h3>同屏比较三份材料</h3>
      <p>
        左下移入委员预览，点击固定。地图、时间轴、表态与总体分差一起保留。右上点 TROUT 或 FILAH
        选择补证起点，补回当前委员后可撤回。右下的菱形单独表示换人模拟。需要放大分析时点图名，按 Esc 收起。
      </p>
      <h3>沿证据深入调查</h3>
      <p>
        行业分差可选择某一来源、某一委员。补回证据会按选定次序重算分差。瀑布图的大字为累计分差，名字下方是这一步增加或减少的量。点「拆分证据」可单独检验该步的一个议题、一个场次或一条记录。点一位新增委员，才会在证据区定位对应的记录。
      </p>
      <p>
        事件对齐把三份材料放在同一排。先看两方都没收录的记录有多少，再点场次或日期，选下方一列回查原始
        ID。会议只按序号排列，行程与到访按各自的日期分组。
      </p>
      <p>
        口径检验的 16
        列分别代表一组规则。点击下方任一圆点，上方的两个菱形会标出仅有一项规则不同的两列，点击对应数值可切换到该口径。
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
      <h3>核对个人活动和原话</h3>
      <p>
        个人画像的两条来源选项控制对照基准。点区域可查看每一条新增到访。理由网络按相同原话或关键词对照。点「第
        7 场住房辩论」可比较同一次讨论里态度相反的两人。
      </p>
      <h3>试一次换人</h3>
      <p>
        以旅游方的三名委员为参照，在记者版中换入 Simone。打开「换人实验」还可比较全部 20
        份名单，预览不改变选择。应用模拟后保留真实来源。切换计权方式，检查判断是否稳定。
      </p>
      <h3>复现结果</h3>
      <p>
        保存快照可记录筛选、名单、证据 ID 和操作路径。快照保存在当前浏览器，换电脑前可导出
        JSON，使用相同数据版本导入。
      </p>
    </section>
  </DialogFrame>
</template>
