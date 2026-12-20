<script setup lang="ts">
import { computed, ref } from 'vue'
import { getStances } from '../../shared/data'
import { signed, sourceName, topicName, shortName } from '../../shared/labels'
import type { Stance } from '../../shared/types'
import { useInvestigation } from '../../shared/store'
import { debateId, neighborhood, originalOrder, reasonIndex, textComparison } from './model'
import RelationFan from './RelationFan.vue'
import PairedVoices from './PairedVoices.vue'
import ActorStudy from './ActorStudy.vue'
import { actors, nearby } from './actors'
import ReasonTimeline from './ReasonTimeline.vue'
const emit = defineEmits<{ trace: []; align: [] }>()
const s = useInvestigation()
const rows = computed(() => originalOrder(getStances(s.detailQuery)))
const stats = computed(() => reasonIndex(s.detailQuery))
const summary = computed(() => textComparison(s.detailQuery))
const wordMode = ref(false)
const isDebate = computed(
  () =>
    current.value?.item_id === debateId ||
    (s.state.filters.meeting === 7 &&
      s.state.filters.topic === 'affordable_housing' &&
      s.state.highlight.some((ref) => ref.kind === 'stance' && ref.id.startsWith(debateId + '|'))),
)
const focusItem = computed(() => (isDebate.value ? debateId : (current.value?.item_id ?? '')))
const paired = computed(
  () => network.value.people.find((r) => r.stance_id === current.value?.stance_id) ?? network.value.people[0],
)
const filterText = ref('')
s.$onAction(({ name }) => {
  if (name === 'reset' || name === 'restore' || name === 'rewind') {
    wordMode.value = false
    filterText.value = ''
  }
})
const entries = computed(() => (wordMode.value ? stats.value.words : stats.value.phrases))
const current = computed(
  () =>
    rows.value.find((r) => r.stance_id === s.state.recordId) ??
    rows.value.find((r) => s.marked('stance', r.stance_id) === 'direct') ??
    rows.value.find((r) => entries.value[0]?.ids.includes(r.stance_id)) ??
    rows.value[0],
)
const network = computed(() => neighborhood(s.highlightScope, focusItem.value))
const filtered = computed(() =>
  entries.value.filter((r) => r.text.toLowerCase().includes(filterText.value.trim().toLowerCase())),
)
const activeRows = computed(() => {
  const hits = rows.value.filter((r) => s.marked('stance', r.stance_id) === 'direct')
  if (hits.length) return hits
  if (!s.state.recordId && entries.value.length)
    return rows.value.filter((r) => entries.value[0].ids.includes(r.stance_id))
  return current.value ? [current.value] : []
})
function show(rs: Stance[], name: string, focus = s.state.focus) {
  if (!rs.length) return
  s.change(name, {
    focus,
    search: '',
    tab: 'stance',
    recordId: rs[0].stance_id,
    highlight: rs.map((r) => ({ kind: 'stance' as const, id: r.stance_id })),
  })
}
function phrase(ids: string[]) {
  show(
    rows.value.filter((r) => ids.includes(r.stance_id)),
    '追查理由 · ' + ids.length + ' 条',
  )
}
function spotlight(r: Stance) {
  s.change('选择委员原话 · ' + r.participant, {
    recordId: r.stance_id,
    tab: 'stance',
    search: '',
    focus: s.state.focus && s.state.focus !== r.participant ? r.participant : s.state.focus,
  })
}
function viewAll() {
  filterText.value = ''
  s.change('恢复全部委员和议题', {
    tab: 'stance',
    missing: false,
    focus: null,
    recordId: null,
    search: '',
    filters: { ...s.state.filters, topic: '', meeting: 0, members: [] },
    highlight: [],
  })
}
function openPaired(r: Stance) {
  show([r], '查看原始理由 · ' + r.participant, r.participant)
  emit('trace')
}
function debate() {
  filterText.value = ''
  wordMode.value = false
  const rs = getStances({ source: 'journalist' }).filter((r) => r.item_id === debateId)
  s.change('记者版 · 第 7 场住房辩论', {
    source: 'journalist',
    tab: 'stance',
    missing: false,
    search: '',
    focus: null,
    recordId: rs[0].stance_id,
    filters: { ...s.state.filters, members: [], topic: 'affordable_housing', meeting: 7 },
    highlight: rs.map((r) => ({ kind: 'stance' as const, id: r.stance_id })),
  })
}
function selectFromNet(rs: Stance[], kind: 'person' | 'item' | 'topic') {
  const first = rs[0]
  if (!first) return
  show(
    rs,
    kind === 'person' ? '委员 · ' + first.participant : topicName[first.topic_id],
    kind === 'person' ? first.participant : null,
  )
}
function jumpItem(id: string) {
  const rs = originalOrder(getStances(s.highlightScope).filter((r) => r.item_id === id))
  if (rs.length) selectFromNet(rs, 'item')
}
const meetings = computed(() => new Set(activeRows.value.map((r) => r.meeting_no)).size)
const users = computed(() => new Set(activeRows.value.map((r) => r.participant)).size)
function openActors() {
  const graph = actors(s.query)
  const example = nearby(graph, s.state.recordId ?? undefined)
  const chosen = example ?? nearby(actors({ source: 'journalist' }))
  s.change('对照同项委员与组织', {
    actorEdge: chosen.members[0].stance_id,
    focus: null,
    missing: false,
    search: '',
    tab: 'stance',
    recordId:
      chosen.members.find((r) => s.current.rows.some((a) => a.stance_id === r.stance_id))?.stance_id ?? null,
    highlight: example ? chosen.rows.map((r) => ({ kind: 'stance', id: r.stance_id })) : [],
  })
}
function trace() {
  if (current.value) {
    spotlight(current.value)
    emit('trace')
  }
}
</script>
<template>
  <section id="voices-room" class="study" aria-label="Q4 理由与关系网络">
    <ActorStudy
      v-if="s.state.actorEdge"
      @trace="emit('trace')"
      @align="emit('align')"
      @close="s.change('回到委员理由网络', { actorEdge: undefined })"
    />
    <template v-else>
      <header class="story-head">
        <div>
          <div class="chapter-tag">Q4　/　理由网络</div>
          <h2>
            {{
              isDebate
                ? network.people.length === 2
                  ? '均分为零，意见一致吗？'
                  : '另一方的意见去哪了？'
                : '谁说了同一句话？'
            }}
          </h2>
        </div>
        <p data-testid="reason-summary">
          {{ s.state.missing ? '记者新增' : sourceName[s.state.source] }} ·
          {{ s.state.focus || '当前范围' }}共 <b>{{ stats.count }}</b> 条非空理由，逐字合并后有
          <b>{{ stats.distinct }}</b> 种，另有 {{ stats.missing }} 条没有理由。
        </p>
      </header>
      <div class="story-line commands">
        <button class="story-action" @click="openActors" data-actor-open>委员与组织 · 同项对照 ↗</button>
        <div v-if="!isDebate" class="story-switch">
          <button :aria-pressed="!wordMode" @click="wordMode = false">相同原文</button
          ><button :aria-pressed="wordMode" @click="wordMode = true">关键词</button>
        </div>
        <button
          v-if="isDebate || s.state.focus || s.query.topics || s.query.meetings"
          class="story-action"
          @click="viewAll"
        >
          恢复全部委员和议题
        </button>
        <button
          v-if="!isDebate"
          class="story-action"
          data-debate
          title="切到记者版，改为第 7 场住房议题，显示全部委员"
          @click="debate"
        >
          看第 7 场住房辩论 · 切到记者版全员 ↗
        </button>
      </div>
      <PairedVoices
        v-if="isDebate && paired"
        :current="paired"
        :people="network.people"
        @speaker="show([$event], '核对 ' + $event.participant, $event.participant)"
        @trace="openPaired"
      />
      <div v-else class="sound">
        <div class="story-items study-canvas">
          <RelationFan
            :ids="activeRows.map((r) => r.stance_id)"
            :current="current?.stance_id"
            @pick="selectFromNet"
          />
          <ReasonTimeline :rows="activeRows" :current="current?.stance_id" @pick="spotlight" />
        </div>
        <div class="story-items">
          <input
            class="find-text"
            type="search"
            aria-label="在当前理由中查词"
            v-model="filterText"
            placeholder="查找原文或词语…"
          />
          <div class="phrases story-list" v-if="filtered.length">
            <button
              v-for="(p, i) of filtered"
              :key="p.text"
              :data-phrase="i"
              :aria-pressed="!!current && p.ids.includes(current.stance_id)"
              @click="phrase(p.ids)"
            >
              <span lang="en">{{ p.text }}</span
              ><b>{{ p.count }}</b>
              <i :style="{ width: (100 * p.count) / entries[0].count + '%' }" />
            </button>
          </div>
          <p v-else class="story-empty">没有匹配的非空理由。请清空查找框或调整筛选。</p>
          <div v-if="current" class="story-items readout">
            <h3>{{ users }} 人 · {{ meetings }} 场 · {{ activeRows.length }} 条</h3>
            <p class="story-quote" lang="en">{{ current.reason || '此项未提供理由。' }}</p>
            <div class="story-line">
              <p class="story-note">
                第 {{ current.meeting_no }} 场 · {{ topicName[current.topic_id] }} ·
                {{ current.item_kind === 'plan' ? '计划' : '讨论' }}
              </p>
              <div class="speakers">
                <button
                  v-for="r of network.people"
                  :key="r.stance_id"
                  :data-speaker="r.participant"
                  :aria-pressed="r.stance_id === current.stance_id"
                  @click="show([r], '核对 ' + r.participant, r.participant)"
                  @mouseenter="s.hover({ kind: 'stance', id: r.stance_id })"
                  @mouseleave="s.hover(null)"
                >
                  {{ shortName(r.participant) }}　{{
                    r.sentiment === null ? '未评分' : signed(r.sentiment, 2)
                  }}
                </button>
              </div>
            </div>
            <code>{{ current.stance_id }}</code>
            <div class="story-links">
              <button data-trace-voice class="story-action" @click="trace">
                回查 {{ shortName(current.participant) }} 的原始记录 ↘
              </button>
              <button
                v-for="n in network.connected"
                :key="n.id"
                class="story-action"
                :title="n.id"
                @click="jumpItem(n.id)"
              >
                查看关联{{ current.item_kind === 'plan' ? '讨论' : '计划' }} ↔
              </button>
            </div>
          </div>
          <p v-else class="story-empty">当前没有可见参与记录。</p>
        </div>
      </div>
      <p class="story-note explain">
        理由按原文去重，词频按包含该词的记录数统计。同一句话可能被同一委员多次记录。<span v-if="s.state.focus"
          >理由只看焦点委员，图中保留其他可见委员。</span
        >
      </p>
      <div class="story-line story-note stats">
        <span>真实来源 · 非空条数 / 不同原文种数</span
        ><span v-for="r of summary" :key="r.source"
          >{{ sourceName[r.source] }}　{{ r.count }} / {{ r.distinct }}</span
        >
      </div>
    </template>
  </section>
</template>
<style scoped>
.sound {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
  gap: 4vw;
  align-items: start;
}
.commands {
  margin-bottom: 22px;
  flex-direction: row-reverse;
}
.phrases {
  max-height: 143px;
}
.phrases button {
  position: relative;
}
.phrases i {
  height: 2px;
  position: absolute;
  left: 0;
  bottom: 0;
  background: var(--book-tide);
}
.find-text {
  background: none;
  padding: 4px 0 6px;
  font-size: 13px;
  border: none;
  border-bottom: 1px solid var(--book-hair);
  color: var(--book-ink);
  outline-offset: 3px;
}
.find-text::placeholder {
  color: var(--book-muted);
}
.explain {
  margin: 15px 0 6px;
}
.study-canvas {
  gap: 10px;
}
.stats {
  gap: 8px;
}
.speakers {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.speakers button {
  font-size: 13px;
  font-weight: 620;
  padding: 4px 0;
}
.speakers button[aria-pressed='true'],
.speakers button:hover {
  color: var(--book-action);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.readout {
  margin-top: 12px;
  gap: 11px;
}
@media (max-width: 950px) {
  .sound {
    grid-template-columns: 1fr;
  }
  .commands {
    flex-direction: row;
  }
}
</style>
