<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { useInvestigation } from '../../shared/store'
import { getEvidence, visible } from '../../shared/data'
import { signed, sourceName, topicName } from '../../shared/labels'
import type { Stance } from '../../shared/types'
import { actors, nearby, outing } from './actors'
import ActorLinks from './ActorLinks.vue'
const emit = defineEmits<{ close: []; trace: []; align: [] }>()
const s = useInvestigation()
const g = computed(() => actors(s.query))
const current = computed(() => nearby(g.value, s.state.actorEdge))
const primary = computed(
  () => current.value?.rows.find((x) => x.stance_id === s.state.actorEdge) ?? current.value?.members[0],
)
const index = computed(() => g.value.events.indexOf(current.value))
const companion = computed(() => {
  const record = current.value
  if (!record) return
  return g.value.events.find(
    (e) =>
      e.kind !== record.kind &&
      !!getEvidence(
        'item_link',
        record.kind === 'discussion' ? record.id + '|' + e.id : e.id + '|' + record.id,
      ),
  )
})
const displayed = computed(() => current.value?.rows.filter((r) => visible(r, s.state.source)) ?? [])
const names = ['TROUT', 'FILAH', 'journalist'] as const
function use(r: Stance, rows: Stance[]) {
  const record = [r, ...rows].find((t) => t.participant_type === 'member' && visible(t, s.state.source))
  s.change('同项关系 · ' + r.participant + ' · 第 ' + r.meeting_no + ' 场', {
    actorEdge: r.stance_id,
    missing: false,
    focus: null,
    tab: 'stance',
    search: '',
    recordId: record?.stance_id ?? null,
    highlight: rows.map((a) => ({ kind: 'stance', id: a.stance_id })),
  })
}
function go(i: number) {
  const e = g.value.events[i]
  if (e) use(e.members[0], e.rows)
}
function example() {
  const item = g.value.events.find((x) => x.id === outing)
  if (item) use(item.members[0], item.rows)
}
function trace(r: Stance, align = false) {
  s.change('从同项关系回查记者版 · ' + r.participant, {
    source: 'journalist',
    focus: r.participant,
    recordId: r.stance_id,
    tab: 'stance',
    missing: false,
    search: '',
    actorEdge: undefined,
    alignmentKind: 'stance',
    alignmentLayout: 'matrix',
    highlight: [{ kind: 'stance', id: r.stance_id }],
  })
  if (align) emit('align')
  else emit('trace')
}
function restoreAll() {
  const item = nearby(actors({ source: 'journalist' }))
  s.change('同项关系 · 恢复全部委员与议题', {
    filters: { ...s.state.filters, meeting: 0, members: [], topic: '' },
    actorEdge: item.members[0].stance_id,
    missing: false,
    recordId: null,
    focus: null,
    highlight: [],
    search: '',
  })
}
</script>
<template>
  <header class="story-head">
    <div>
      <div class="chapter-tag">Q4　/　同一事项</div>
      <h2>谁的意见留下了？</h2>
    </div>
    <p>
      在记者版中，{{ g.members.length }} 位委员和 {{ g.organizations.length }} 家组织共同出现在
      <b>{{ g.events.length }} 个事项</b>。当前材料为{{
        sourceName[s.state.source]
      }}，实线是收录的参与，虚线是遗漏的参与。组织评分不计入委员分差。
    </p>
  </header>
  <div class="story-line controls">
    <div class="story-switch">
      <button data-actor-close @click="emit('close')">返回理由网络</button>
      <button
        :aria-pressed="current?.id === outing"
        @click="example"
        :disabled="!g.events.some((x) => x.id === outing)"
        data-actor-example
      >
        示例 · 历史街区徒步游
      </button>
    </div>
    <div class="story-switch">
      <button
        v-for="k in names"
        :key="k"
        :aria-pressed="s.state.source === k"
        :aria-label="'关系对照 · ' + sourceName[k]"
        :data-actor-source="k"
        @click="s.chooseSource(k)"
      >
        {{ sourceName[k] }}
      </button>
    </div>
  </div>
  <div v-if="current" class="story-columns cross-exam">
    <div>
      <ActorLinks :graph="g" :active="current.id" :source="s.state.source" @pick="use" />
      <p class="story-note">
        中间按场次排，圆为讨论，菱形为计划。两端点越大，参与的同类事项越多。点一端选人或组织，再点中间事项读原话。<br />图中依据同一事项
        ID 连线，不能据此推断有人私下接触。
      </p>
    </div>
    <div class="testimony">
      <div class="story-line">
        <h3>{{ topicName[current.topic] }}</h3>
        <div class="pager">
          <button @click="go(index - 1)" :disabled="!index" aria-label="上一个共同事项">
            <ArrowLeft :size="16" />
          </button>
          {{ index + 1 }} / {{ g.events.length }}
          <button @click="go(index + 1)" :disabled="index + 1 >= g.events.length" aria-label="下一个共同事项">
            <ArrowRight :size="16" />
          </button>
        </div>
      </div>
      <p data-actor-coverage>
        第 {{ current.meeting }} 场 · {{ current.kind === 'plan' ? '计划' : '讨论' }}　{{
          sourceName[s.state.source]
        }}收录 <b>{{ displayed.length }} / {{ current.rows.length }}</b> 条参与
      </p>
      <div class="legend story-note"><span>原文取自记者版</span><span>旅游　渔业　记者</span></div>
      <div v-for="r in current.rows" :key="r.stance_id" :class="{ selected: r === primary }" class="voice">
        <button
          class="speaker"
          :data-actor-edge="r.stance_id"
          :aria-pressed="r === primary"
          @click="use(r, [r])"
        >
          <b
            >{{ r.participant }} <small>{{ r.participant_type === 'member' ? '委员' : '组织' }}</small></b
          >
          <em :class="{ low: r.sentiment !== null && r.sentiment < 0 }">{{
            r.sentiment === null ? '未评分' : signed(r.sentiment, 2)
          }}</em>
          <span class="dots"
            ><i
              v-for="k of names"
              :key="k"
              :title="sourceName[k] + (visible(r, k) ? '收录' : '未收录')"
              :aria-label="sourceName[k] + (visible(r, k) ? '收录' : '未收录')"
              :class="{ seen: visible(r, k) }"
          /></span>
        </button>
        <p
          lang="en"
          class="excerpt"
          :class="{ match: current.matches.some((x) => x.org === r || x.member === r) }"
        >
          {{ r.reason || '未附理由' }}
        </p>
      </div>
      <p v-if="current.matches.length" class="story-note common" data-actor-match>
        下划线标出了委员与组织完全相同的原话。{{
          current.matches.some(
            (m) =>
              m.member.sentiment !== null &&
              m.org.sentiment !== null &&
              m.member.sentiment !== m.org.sentiment,
          )
            ? '文字一致，评分不同。'
            : ''
        }}
      </p>
      <code>{{ primary.stance_id }}</code>
      <div class="story-links">
        <template v-if="primary.participant_type === 'member'"
          ><button data-actor-trace @click="trace(primary)">查委员原始记录 ↘</button>
          <button data-actor-align @click="trace(primary, true)">对齐这一条 ↗</button></template
        >
        <template v-else><small>组织原文只作旁证</small></template>
        <button v-if="companion" data-companion @click="use(companion.members[0], companion.rows)">
          查关联{{ companion.kind === 'plan' ? '计划' : '讨论' }} ↔
        </button>
      </div>
    </div>
  </div>
  <div v-else class="story-empty">
    当前范围没有委员与组织在同一事项下的参与记录。<button class="story-action" @click="restoreAll">
      恢复全部委员、场次和议题
    </button>
  </div>
</template>
<style scoped>
.controls {
  margin-bottom: 18px;
}
.cross-exam {
  grid-template-columns: minmax(0, 1.36fr) minmax(0, 1fr);
  gap: 5vw;
  align-items: center;
}
.testimony {
  display: grid;
  gap: 9px;
  min-width: 0;
}
.pager {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12px;
  color: var(--book-muted);
}
.pager button {
  padding: 5px;
}
.legend {
  display: flex;
  justify-content: space-between;
  padding-top: 3px;
}
[data-actor-coverage] {
  font-size: 13px;
  color: var(--book-muted);
}
[data-actor-coverage] b {
  color: var(--book-action);
}
.voice {
  border-top: 1px solid var(--muteline);
  padding: 9px 0 5px;
}
.voice.selected {
  border-color: var(--book-action);
}
.voice.selected .speaker b {
  color: var(--book-action);
}
.speaker {
  width: 100%;
  display: flex;
  gap: 12px;
  align-items: baseline;
  text-align: left;
}
.speaker b {
  font-family: var(--book-title);
  font-size: clamp(15px, 1.22vw, 23px);
  margin-right: auto;
}
.speaker small {
  color: var(--book-muted);
  font-size: 11px;
}
.speaker em {
  font: 600 14px var(--book-mono);
  white-space: nowrap;
}
.dots {
  display: flex;
  gap: 26px;
  align-self: center;
  padding-right: 7px;
}
.dots i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid var(--book-hair);
}
.dots .seen {
  background: var(--book-tide);
  border-color: var(--book-tide);
}
.excerpt {
  font:
    italic clamp(16px, 1.35vw, 23px) / 1.35 Georgia,
    serif;
  overflow-wrap: anywhere;
  padding: 4px 0;
}
.match {
  text-decoration: underline;
  text-decoration-color: var(--book-action);
  text-underline-offset: 4px;
  text-decoration-thickness: 1px;
}
@media (max-width: 940px) {
  .cross-exam {
    grid-template-columns: 1fr;
    gap: 23px;
  }
  .dots {
    gap: 25px;
  }
}
</style>
