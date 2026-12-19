<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useInvestigation } from '../../shared/store'
import { getEvidence } from '../../shared/data'
import { signed, sourceName, shortName, zoneName } from '../../shared/labels'
import { portrait, reporterMembers, type Party } from './model'
import type { Source, Visit } from '../../shared/types'
import VisitFlow from './VisitFlow.vue'
import MissingRanks from './MissingRanks.vue'
const emit = defineEmits<{ trace: []; atlas: []; sample: []; voices: [] }>()
const s = useInvestigation()
const party = ref<Party>('TROUT')
const names = computed(() => reporterMembers.filter((n) => !s.query.members || s.query.members.includes(n)))
const candidate = 'Teddy Goldstein'
const selected = computed(
  () => s.state.focus ?? (names.value.includes(candidate) ? candidate : names.value[0]),
)
const person = computed(() => portrait(s.query, selected.value, s.options, party.value))
const metrics = [
  ['stances', '参与'],
  ['trips', '行程'],
  ['visits', '到访'],
] as const
const selectedVisits = computed(() => {
  const added = person.value.additions.visits
  const selected = new Set(s.state.highlight.filter((r) => r.kind === 'visit').map((r) => r.id))
  const group = added.filter((v) => selected.has(v.visit_id))
  return group.length ? group : added
})
const visitSample = computed(() => {
  const rows = selectedVisits.value
  const first = s.state.highlight.find((r) => r.kind === 'visit')
  return (
    rows.find((v) => v.trip_id === s.state.recordId && first?.id === v.visit_id) ??
    rows.find((v) => v.trip_id === s.state.recordId) ??
    rows[0]
  )
})
const offset = computed(() =>
  selectedVisits.value.findIndex((v) => v.visit_id === visitSample.value?.visit_id),
)
function move(delta: number) {
  const rows = selectedVisits.value
  const n = (offset.value + delta + rows.length) % rows.length
  showMissing([rows[n], ...rows.filter((_, i) => i !== n)])
}
watch(
  () => s.state.source,
  (q) => {
    if (q === 'TROUT' || q === 'FILAH') party.value = q
  },
)
s.$onAction(({ name, after }) => {
  if (name === 'reset' || name === 'restore' || name === 'rewind')
    after(() => {
      party.value = s.state.source === 'FILAH' ? 'FILAH' : 'TROUT'
    })
})
function choose(name: string, source: Source = s.state.source) {
  s.change('核查 ' + name + ' · ' + sourceName[source], {
    focus: name,
    source,
    missing: false,
    search: '',
    recordId: null,
  })
}
function showMissing(rows: Visit[], name = selected.value) {
  if (!rows.length) return
  s.change('记者版 · ' + shortName(name) + ' 的新增到访', {
    source: 'journalist',
    focus: name,
    tab: 'trip',
    recordId: rows[0].trip_id,
    missing: false,
    search: '',
    highlight: rows.map((v) => ({ kind: 'visit' as const, id: v.visit_id })),
  })
}
function seeMap() {
  if (
    visitSample.value &&
    (s.state.source !== 'journalist' ||
      !person.value.additions.visits.some((v) => s.marked('visit', v.visit_id)))
  )
    showMissing([visitSample.value])
  emit('atlas')
}
function seeTrip() {
  if (visitSample.value) {
    showMissing([visitSample.value])
    emit('trace')
  }
}
function seeLoss(rows: Visit[], name: string) {
  party.value = 'FILAH'
  showMissing(rows, name)
}
function seeMeeting() {
  const r = person.value.additions.stances[0]
  if (!r) return
  s.change('查阅未收录的参与记录', {
    source: party.value,
    focus: selected.value,
    missing: true,
    tab: 'stance',
    search: '',
    recordId: r.stance_id,
    highlight: person.value.additions.stances.map((x) => ({ kind: 'stance' as const, id: x.stance_id })),
  })
  emit('trace')
}
</script>
<template>
  <section id="people-room" class="study" aria-label="Q4 个人画像">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q4　/　个人画像</div>
        <h2>{{ selected }}</h2>
      </div>
      <p>
        从{{ sourceName[party] }}对照记者版，多出 <b>{{ person.additions.stances.length }}</b> 条参与、<b>{{
          person.additions.trips.length
        }}</b>
        次行程与 <b>{{ person.additions.visits.length }}</b> 条到访。{{
          person.additions.stances.length ? '可继续回查未收录的表态。' : '可见的会议参与记录没有增加。'
        }}
      </p>
    </header>
    <div class="story-line">
      <div class="story-switch">
        <button
          v-for="n of names"
          :key="n"
          @click="choose(n)"
          :data-profile="n"
          :aria-pressed="n === selected"
        >
          {{ shortName(n) }}
        </button>
      </div>
      <div class="story-switch">
        <button
          v-for="k of ['TROUT', 'FILAH'] as const"
          :key="k"
          @click="party = k"
          :aria-pressed="party === k"
        >
          与{{ sourceName[k] }}比
        </button>
      </div>
    </div>
    <div class="story-columns profile">
      <div class="story-items">
        <div class="portrait legends" data-coverage-hint>
          <span>来源</span><span v-for="[, label] of metrics" :key="label">{{ label }}</span
          ><span>个人分差</span>
        </div>
        <button
          v-for="r of person.sources"
          :key="r.source"
          class="portrait stats"
          :data-portrait="r.source"
          :aria-pressed="r.source === s.state.source"
          @click="choose(selected, r.source)"
        >
          <span>{{ sourceName[r.source] }}</span>
          <div v-for="[key] of metrics" :key="key">
            {{ r[key] }}<i :style="{ width: (r[key] / Math.max(1, person.complete[key])) * 100 + '%' }" />
          </div>
          <b>{{ signed(r.score.gap) }}</b>
        </button>
        <p class="story-note">
          每列以本人记者版为满长。0
          表示此来源无可见记录。「不可比」表示评分条件不足。点一行同步全局来源与委员。
        </p>
        <p v-if="selected === candidate" class="story-note">
          题面没有指定人选。默认逐条计权下，Teddy 在旅游方收录的三位委员中个人分差最低，因此选他核查。
        </p>
        <p v-if="person.additions.visits.length && !person.additions.stances.length" class="story-read">
          补回后，出行覆盖扩大，会议评分保留。地点所属区域无法证明访问目的。
        </p>
        <button v-if="person.additions.stances.length" class="story-action" @click="seeMeeting">
          查阅 {{ person.additions.stances.length }} 条新增参与 ↘
        </button>
      </div>
      <div class="story-items">
        <VisitFlow :person="person" @pick="showMissing($event)" />
        <template v-if="visitSample"
          ><p class="story-note">
            新增到访 · {{ visitSample.time }}　{{ getEvidence('place', visitSample.place_id)?.name
            }}<br /><code data-testid="visit-current">{{ visitSample.visit_id }}</code>
          </p>
          <div class="story-links">
            <template v-if="selectedVisits.length > 1"
              ><button aria-label="上一条新增到访" @click="move(-1)">←</button>
              <span class="story-mono">{{ offset + 1 }} / {{ selectedVisits.length }}</span>
              <button aria-label="下一条新增到访" @click="move(1)">→</button></template
            >
            <button data-show-visit class="story-action" @click="seeTrip">查行程原文 ↘</button
            ><button class="story-action" @click="seeMap">去地图核对 ↗</button>
          </div>
        </template>
        <p v-else class="story-empty">本次对照没有新增到访。</p>
      </div>
    </div>
    <div class="story-links further">
      <button class="story-action" @click="emit('sample')">再看渔业方 · 谁的记录缺得最多 ↓</button
      ><button class="story-action" @click="emit('voices')">从理由网络核查原话 ↓</button>
    </div>
  </section>
  <MissingRanks @inspect="seeLoss" @atlas="emit('atlas')" />
</template>
<style scoped>
.profile {
  margin-top: 20px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr);
  align-items: center;
  gap: 4vw;
}
.omissions {
  margin-top: 45px;
}
.portrait {
  display: grid;
  width: 100%;
  grid-template-columns: 61px repeat(3, 1fr) 83px;
  gap: 12px;
  text-align: right;
  align-items: center;
  color: var(--book-muted);
}
.legends {
  font-size: 12px;
}
.stats {
  height: 48px;
  padding: 4px 0;
}
.stats[aria-pressed='true'],
.stats:hover {
  color: var(--book-action);
}
.stats div {
  position: relative;
  padding-bottom: 5px;
  font: 520 18px var(--book-mono);
}
.stats i {
  position: absolute;
  left: 0;
  bottom: 0;
  background: currentColor;
  height: 4px;
}
.further {
  margin-top: 24px;
}
@media (max-width: 970px) {
  .profile {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 720px) {
  .portrait {
    grid-template-columns: 52px repeat(3, 1fr) 64px;
    gap: 8px;
    font-size: 12px;
  }
  .stats div {
    font-size: 14px;
  }
}
</style>
