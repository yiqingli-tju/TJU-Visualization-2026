<script setup lang="ts">
import { computed } from 'vue'
import type { Stance } from '../../shared/types'
import { sourceName, topicName, signed, sectorName } from '../../shared/labels'
import { useInvestigation } from '../../shared/store'
const props = defineProps<{ people: Stance[]; current: Stance }>()
const emit = defineEmits<{ speaker: [r: Stance]; trace: [r: Stance] }>()
const s = useInvestigation()
const ordered = computed(() => [...props.people].sort((a, b) => (a.sentiment ?? 0) - (b.sentiment ?? 0)))
const mean = computed(() => {
  const scores = ordered.value.flatMap((p) => (p.sentiment == null ? [] : [p.sentiment]))
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
})
const opposed = computed(
  () =>
    ordered.value.some((x) => (x.sentiment ?? 0) < 0) && ordered.value.some((x) => (x.sentiment ?? 0) > 0),
)
</script>
<template>
  <div class="counter" :class="{ single: ordered.length === 1 }">
    <div class="cap">
      <h3>
        第 {{ current.meeting_no }} 场　{{ topicName[current.topic_id] }} ·
        {{ current.item_kind === 'discussion' ? '讨论' : '计划' }}
      </h3>
      <span class="story-note"
        >{{ sectorName[current.sector] }}标签　/　同一事项共 {{ people.length }} 条可见参与</span
      >
    </div>
    <div class="contrast">
      <article v-for="p of ordered" :key="p.stance_id" :class="{ chosen: p.stance_id === current.stance_id }">
        <button
          :data-speaker="p.participant"
          :aria-pressed="p.stance_id === current.stance_id"
          @click="emit('speaker', p)"
          @mouseenter="s.hover({ kind: 'stance', id: p.stance_id })"
          @mouseleave="s.hover(null)"
        >
          <strong>{{ p.participant }}</strong>
          <b>{{ p.sentiment == null ? '未评分' : signed(p.sentiment, 2) }}</b>
        </button>
        <p lang="en" class="story-quote">{{ p.reason || '未记理由' }}</p>
        <span class="story-note"
          >收录于　{{
            [p.in_TROUT && sourceName.TROUT, p.in_FILAH && sourceName.FILAH, sourceName.journalist]
              .filter(Boolean)
              .join(' · ')
          }}</span
        >
        <button class="story-action" @click="emit('trace', p)">核对原话与证据 ID ↘</button>
      </article>
      <div class="balance" v-if="people.length > 1">
        <span>同项均分</span>
        <b>{{ mean == null ? '—' : signed(mean, 2) }}</b>
        <span>{{ opposed ? '两人方向相反' : '只比较该事项' }}</span>
      </div>
    </div>
    <div class="foot">
      <code>{{ current.item_id }}</code>
      <p v-if="opposed && mean === 0">均分为零来自正负抵消。只看一方材料，会错过另一种意见。</p>
      <p v-else-if="people.length === 1">当前范围只看到一条参与记录。单方遗漏可能隐藏其他人的意见。</p>
    </div>
  </div>
</template>
<style scoped>
.counter {
  min-width: 0;
  padding: 6px 0 16px;
}
.cap,
.foot {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.contrast {
  display: grid;
  grid-template-columns: 1fr minmax(106px, 0.36fr) 1fr;
  gap: 4vw;
  align-items: center;
  margin: clamp(34px, 6vh, 75px) 0;
}
.single .contrast {
  grid-template-columns: 1fr;
  margin-block: 24px;
}
.single article {
  max-width: 43em;
}
article {
  min-width: 0;
  display: flex;
  align-items: start;
  flex-direction: column;
  gap: 14px;
  align-self: stretch;
}
article > * {
  width: 100%;
}
article button:first-child {
  border-block: 1px solid var(--book-hair);
  padding-block: 8px;
  justify-content: space-between;
  font: 550 clamp(20px, 2vw, 36px) var(--book-title);
}
article.chosen button:first-child,
article button:first-child:hover {
  color: var(--book-action);
  border-color: currentColor;
}
article .story-quote {
  font-size: clamp(19px, 1.8vw, 29px);
  min-height: 4em;
}
article button.story-action {
  width: auto;
}
article .story-note {
  margin-top: auto;
}
.balance {
  grid-column: 2;
  grid-row: 1;
  display: flex;
  flex-flow: column;
  align-items: center;
  gap: 6px;
  color: var(--book-muted);
  font-size: 13px;
}
.balance b {
  font: italic 500 clamp(36px, 4vw, 69px) / 1.1 Georgia;
  color: var(--book-action);
}
.foot p {
  font-size: 14px;
  font-weight: 600;
}
@media (max-width: 720px) {
  .contrast {
    display: flex;
    flex-direction: column;
    margin: 21px 0;
  }
  .balance {
    flex-flow: row;
  }
  .balance b {
    font-size: 25px;
  }
  article {
    gap: 6px;
  }
  article .story-quote {
    min-height: 0;
  }
}
</style>
