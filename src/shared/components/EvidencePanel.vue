<script setup lang="ts">
import { computed } from 'vue'
import { ScanEye, Check, Minus, MapPin, Quote, Highlighter } from '@lucide/vue'
import { useInvestigation } from '../store'
import { sourceName, sectorName, topicName, signed, zoneName } from '../labels'
import { getEvidence, visible } from '../data'
import type { Source } from '../types'
const store = useInvestigation()
const emit = defineEmits<{ desk: [] }>()
function inspectInDesk() {
  const row = record.value
  if (!row) return
  store.change('在工作台查看 ' + row.person + ' 的' + (row.kind === 'trip' ? '行程' : '表态'), {
    focus: row.person,
    tab: row.kind,
    recordId: row.id,
    search: '',
    highlight: [{ kind: row.kind, id: row.id }],
  })
  emit('desk')
}
const record = computed(() => store.selected)
const context = computed(() => store.detailQuery.source)
const item = computed(() =>
  record.value?.kind === 'stance' ? getEvidence('item', record.value.row.item_id, context.value) : undefined,
)
const party: Source[] = ['TROUT', 'FILAH', 'journalist']
const inclusion = computed(() => {
  const r = record.value
  if (r?.kind !== 'stance') return ''
  if (store.state.missing) return '补证对照，不计入当前分差'
  if (store.current.ids.includes(r.id))
    return r.row.sector === 'mixed' ? '已计入分差（海鲜节同时计入两个行业）' : '已计入分差'
  if (r.row.sentiment === null) return '缺少评分，未计入'
  if (store.state.excludeHousing && r.row.topic_affordable_housing) return '已排除住房，未计入'
  if (store.state.memberEqual && ['tourism', 'fishing'].includes(r.row.sector))
    return '该委员缺少另一行业的有效评分，按委员等权时未计入'
  return '非单行业，未计入'
})
</script>
<template>
  <section class="panel evidence" aria-label="原始证据" aria-live="polite">
    <div class="panel-head">
      <h2><ScanEye />证据详情</h2>
      <span v-if="record" class="label" :class="{ amber: store.state.missing }">{{
        store.state.missing ? '记者版补证' : sourceName[context]
      }}</span>
    </div>
    <div v-if="!record" class="empty">暂无可查看的证据</div>
    <template v-else>
      <p class="notice" v-if="store.selectionChanged">
        先前选中的记录在当前条件下不可见，已显示首条可见记录。
      </p>
      <div class="origin-flags">
        <span v-for="src in party" :key="src" :class="{ present: visible(record.row, src) }">
          <Check v-if="visible(record.row, src)" /><Minus v-else />{{ sourceName[src]
          }}{{ visible(record.row, src) ? '收录' : '缺失' }}
        </span>
      </div>
      <div class="between record-title">
        <strong>{{ record.person }}</strong>
        <div class="row">
          <button class="plain" @click="inspectInDesk" data-evidence-desk>工作台对照 ↑</button>
          <button
            class="plain"
            data-testid="highlight-record"
            title="在其他视图中标出与这条记录相关的委员、地点、议题等，不改变统计"
            @click="store.select([{ kind: record.kind, id: record.id }])"
          >
            <Highlighter />高亮相关
          </button>
          <button
            class="plain"
            @click="store.focus(store.state.focus === record.person ? null : record.person)"
          >
            {{ store.state.focus === record.person ? '取消聚焦' : '聚焦此人' }}
          </button>
        </div>
      </div>
      <template v-if="record.kind === 'stance'">
        <p class="context">
          第 {{ record.row.meeting_no }} 场　/　{{ topicName[record.row.topic_id] }}　/　{{
            record.row.item_kind === 'plan' ? '计划' : '讨论'
          }}
        </p>
        <div class="reason">
          <div class="row"><Quote />原始理由</div>
          <p lang="en">{{ record.row.reason || '未记录理由' }}</p>
        </div>
        <div class="between stance-stat">
          <span
            >{{ sectorName[record.row.sector] }}评分
            <b>{{ record.row.sentiment === null ? '缺失' : signed(record.row.sentiment, 2) }}</b></span
          >
          <small>{{ inclusion }}</small>
        </div>
        <p class="hint" v-if="item">{{ item.title }}</p>
      </template>
      <template v-else>
        <p class="context">
          {{ record.row.date }}　/　原始钟点 {{ record.row.start_raw }} – {{ record.row.end_raw }}
        </p>
        <div class="timing" v-if="context === 'journalist' && !store.state.filters.place">
          <span
            >整段行程推断 <b>{{ record.row.duration_min }}</b> 分钟</span
          >
          <span
            >观测跨度 <b>{{ record.row.observed_span_min }}</b> 分钟</span
          >
        </div>
        <h3 class="visit-title"><MapPin />可见到访 {{ store.visits.length }} 条</h3>
        <ul class="stops">
          <li
            v-for="v in store.visits"
            :key="v.visit_id"
            :class="{ selectedVisit: store.marked('visit', v.visit_id) === 'direct' }"
          >
            <details
              :open="store.state.highlight[0]?.kind === 'visit' && store.state.highlight[0].id === v.visit_id"
            >
              <summary>
                <b>{{ v.time.slice(5, 16) }}</b
                >{{ v.tied_time ? ' 同刻　' : '　' }}{{ zoneName[v.zone || ''] ?? '未知区域' }}
              </summary>
              <p class="between">
                <span>记者版地名　{{ getEvidence('place', v.place_id)?.name }}</span>
                <button
                  class="plain"
                  :data-place="v.place_id"
                  @click="store.select([{ kind: 'place', id: v.place_id }])"
                >
                  <Highlighter />高亮此地点
                </button>
              </p>
              <p>原始时间　{{ v.time_raw }}</p>
              <p v-if="v.minutes_to_next != null">距下一时刻 {{ v.minutes_to_next }} 分钟，可能含路程。</p>
              <code>{{ v.visit_id }}</code>
            </details>
          </li>
        </ul>
        <p v-if="!store.visits.length" class="notice">有这次行程，但本来源未提供可见地点。</p>
      </template>
      <details :key="record.id" class="raw">
        <summary>查看记录 ID 与原始字段</summary>
        <code>{{ record.id }}</code>
        <template v-if="record.kind === 'stance'">
          <p>行业标签　{{ record.row.industry || '缺失' }}</p>
          <p>记录所属会议　{{ getEvidence('meeting', 'Meeting_' + record.row.meeting_no)?.date_raw }}</p>
        </template>
        <template v-else>
          <p>原始日期　{{ record.row.date_raw }} {{ record.row.year_fixed ? '（年份按 2040 推断）' : '' }}</p>
          <p v-if="context === 'journalist'">
            推断结束　{{ record.row.end_inferred }}（末次到访日期 + 原结束钟点）{{
              record.row.overlaps ? '，与其他行程重叠' : ''
            }}
          </p>
        </template>
      </details>
    </template>
  </section>
</template>

<style scoped>
.selectedVisit {
  box-shadow: inset 2px 0 0 var(--book-action);
  padding-left: 8px;
}
</style>
