<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, ChevronLeft, Search, FileText, X, Route } from '@lucide/vue'
import { useInvestigation } from '../../shared/store'
import { topicName, signed, sectorName, sourceName } from '../../shared/labels'
import { reasons } from '../../shared/analytics'
import { getStances } from '../../shared/data'
const store = useInvestigation()
const size = 6
const onlyMarked = ref(false)
const markedRows = computed(() => store.records.filter((r) => store.marked(r.kind, r.id) === 'direct'))
const narrowed = computed(() => onlyMarked.value && markedRows.value.length > 0)
const listing = computed(() => (narrowed.value ? markedRows.value : store.records))
function toggleList() {
  onlyMarked.value = !narrowed.value
  if (narrowed.value && !markedRows.value.some((r) => r.id === store.selected?.id)) {
    store.change('定位高亮列表首条', { recordId: markedRows.value[0].id })
  }
}
// 仅改变明细的分页范围，保持全局计分与选中对象不变。
watch(
  () =>
    JSON.stringify([
      store.state.tab,
      store.state.source,
      store.state.search,
      store.state.filters,
      store.state.focus,
      store.state.missing,
      store.state.highlight,
    ]),
  () => {
    onlyMarked.value = false
  },
)

const page = computed(() =>
  Math.max(0, Math.floor(listing.value.findIndex((r) => r.id === store.selected?.id) / size)),
)
const rows = computed(() => listing.value.slice(page.value * size, (page.value + 1) * size))
const summary = computed(() => reasons(getStances(store.detailQuery)))
const search = ref('')
watch(
  () => store.state,
  (v) => {
    search.value = v.search
  },
  { immediate: true },
)
store.$onAction(({ name }) => {
  if (name === 'reset' || name === 'restore' || name === 'rewind') onlyMarked.value = false
  if (name === 'reset') search.value = ''
})
function switchView(tab: 'stance' | 'trip') {
  if (store.state.tab === tab) return
  store.change(tab === 'stance' ? '查看会议参与记录' : '查看行程记录', { tab, search: '', recordId: null })
}
function find() {
  const text = search.value.trim()
  store.change(text ? '查找 ' + text : '清空查找', { search: text, recordId: null })
}
function turn(delta: number) {
  const record = listing.value[(page.value + delta) * size]
  if (record) store.change('明细第 ' + (page.value + 1 + delta) + ' 页', { recordId: record.id })
}
</script>
<template>
  <section class="panel records" aria-label="记录明细">
    <div class="panel-head">
      <div class="row tabs">
        <button :aria-pressed="store.state.tab === 'stance'" @click="switchView('stance')">
          <FileText />会议参与
        </button>
        <button :aria-pressed="store.state.tab === 'trip'" @click="switchView('trip')">
          <Route />行程记录
        </button>
      </div>
      <form class="search" @submit.prevent="find">
        <button class="icon" aria-label="查找记录"><Search /></button>
        <input
          type="search"
          aria-label="搜索记录"
          maxlength="120"
          :placeholder="store.state.tab === 'stance' ? '委员、议题、理由或 ID' : '委员、日期或行程 ID'"
          v-model="search"
          @input="!search && store.state.search && find()"
        />
      </form>
    </div>
    <div class="between record-controls">
      <div class="row">
        <button class="tag" v-if="store.state.focus" @click="store.focus(null)">
          {{ store.state.focus }}<X />
        </button>
        <span
          >{{ store.state.missing ? '记者版补证' : sourceName[store.state.source] }} ·
          {{ store.records.length }} 条</span
        >
      </div>
      <label v-if="store.state.source !== 'journalist'"
        ><input
          type="checkbox"
          :checked="store.state.missing"
          @change="
            store.change(store.state.missing ? '回到所选来源' : '显示记者版新增记录', {
              missing: !store.state.missing,
              recordId: null,
            })
          "
        />
        仅看记者版新增{{ store.state.tab === 'stance' ? '表态' : '行程' }}</label
      >
      <span v-else-if="store.state.tab === 'stance' && !store.state.search"
        >{{ summary.count }} 条理由，去重后 {{ summary.distinct }} 种</span
      >
      <span v-else-if="store.state.tab === 'trip'">按行程 ID 排列</span>
    </div>
    <button
      v-if="markedRows.length && markedRows.length < store.records.length"
      data-limit-records
      class="plain ac-marked-list"
      :aria-pressed="narrowed"
      @click="toggleList"
    >
      {{
        narrowed ? '显示全部 ' + store.records.length + ' 条' : '只列高亮的 ' + markedRows.length + ' 条'
      }}
      · 仅改变明细
    </button>
    <div class="rec-grid column-labels" :class="store.state.tab">
      <template v-if="store.state.tab === 'stance'"
        ><span>场次</span><span>委员</span><span>议题</span><span>行业</span><span>评分</span></template
      >
      <template v-else
        ><span>行程</span><span>委员</span><span>开始日期</span><span>开始时间</span
        ><span>到访</span></template
      >
    </div>
    <button
      class="rec-grid rec-row"
      v-for="r in rows"
      :key="r.id"
      :class="r.kind"
      :data-record="r.id"
      :data-mark="store.marked(r.kind, r.id) ?? undefined"
      :data-hover="store.isHovered(r.kind, r.id) || undefined"
      :aria-pressed="store.selected?.id === r.id"
      @click="
        store.change(
          '核对 ' +
            r.person +
            ' 的' +
            (r.kind === 'trip' ? r.id : '第 ' + r.row.meeting_no + ' 场 · ' + topicName[r.row.topic_id]),
          { recordId: r.id },
        )
      "
    >
      <template v-if="r.kind === 'stance'">
        <span>#{{ String(r.row.meeting_no).padStart(2, '0') }}</span>
        <span>{{ r.person }}</span>
        <span
          >{{ topicName[r.row.topic_id] }}
          <small>{{ r.row.item_kind === 'plan' ? '计划' : '讨论' }}</small></span
        >
        <span
          ><span class="sector" :class="r.row.sector">{{ sectorName[r.row.sector] }}</span></span
        >
        <span>{{ r.row.sentiment === null ? '缺失' : signed(r.row.sentiment, 2) }}</span>
      </template>
      <template v-else>
        <span>{{ r.id }}</span
        ><span>{{ r.person }}</span> <span>{{ r.row.date }}</span
        ><span>{{ r.row.start_raw.slice(0, 5) }}</span>
        <span>{{ r.row.visibleVisits }} 次</span>
      </template>
      <ChevronRight />
    </button>
    <div v-if="!rows.length" class="empty">当前条件下没有可见记录。请切换来源或调整筛选。</div>
    <div class="between pages" v-else>
      <small>第 {{ page * size + 1 }}–{{ page * size + rows.length }} 条，共 {{ listing.length }} 条</small>
      <div class="row">
        <button class="icon" aria-label="上一页" :disabled="page === 0" @click="turn(-1)">
          <ChevronLeft />
        </button>
        <span>{{ page + 1 }} / {{ Math.ceil(listing.length / size) }}</span>
        <button
          class="icon"
          aria-label="下一页"
          :disabled="(page + 1) * size >= listing.length"
          @click="turn(1)"
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ac-marked-list {
  margin: 0 0 9px;
  color: var(--book-action);
  font-size: 12px;
}
</style>
