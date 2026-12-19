<script setup lang="ts">
import { computed } from 'vue'
import { db } from '../../shared/data'
import { shortName, topicName } from '../../shared/labels'
import type { Stance } from '../../shared/types'
const props = defineProps<{ rows: Stance[]; current?: string }>()
const emit = defineEmits<{ pick: [r: Stance] }>()
const days = computed(() =>
  db.meetings.map((m) => ({
    no: m.meeting_no,
    rows: props.rows.filter((r) => r.meeting_no === m.meeting_no),
  })),
)
</script>
<template>
  <div class="speaking" v-if="rows.length">
    <span class="story-note">按场次回查<br />一点一条</span>
    <div v-for="d of days" :key="d.no" class="slot">
      <div class="stack">
        <button
          v-for="r in d.rows"
          :key="r.stance_id"
          :data-verbatim="r.stance_id"
          :aria-pressed="current === r.stance_id"
          :aria-label="'阅读 ' + r.stance_id"
          :title="shortName(r.participant) + ' · 第 ' + d.no + ' 场 · ' + topicName[r.topic_id]"
          @click="emit('pick', r)"
        >
          <i />
        </button>
      </div>
      <small>{{ d.no }}</small>
    </div>
  </div>
</template>
<style scoped>
.speaking {
  display: grid;
  gap: 6px;
  grid-template-columns: 80px repeat(16, 1fr);
  align-items: end;
  min-height: 51px;
}
.stack {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  margin-bottom: 4px;
}
.slot {
  text-align: center;
  padding-bottom: 2px;
}
.slot small {
  display: block;
  border-top: 1px solid var(--book-hair);
  font: 11px var(--book-mono);
  padding-top: 4px;
}
.stack button {
  width: 15px;
  height: 15px;
}
.stack i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--book-tide);
}
.stack button[aria-pressed='true'] i,
.stack button:hover i {
  background: var(--book-action);
  outline: 1px solid var(--book-action);
  outline-offset: 2px;
}
@media (max-width: 720px) {
  .speaking {
    grid-template-columns: repeat(16, 1fr);
    gap: 2px;
  }
  .speaking > span {
    display: none;
  }
  .stack button {
    width: 14px;
    height: 14px;
  }
  .slot small {
    font-size: 10px;
  }
}
</style>
