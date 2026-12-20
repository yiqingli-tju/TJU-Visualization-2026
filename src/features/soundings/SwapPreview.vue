<script setup lang="ts">
import { computed } from 'vue'
import { members, baseRoster, useInvestigation } from '../../shared/store'
import { rosterId, combinationsReport } from '../people/rosters'
import { signed, shortName } from '../../shared/labels'

const props = defineProps<{ draft: string[] }>()
const out = defineModel<string>('out', { required: true })
const emit = defineEmits<{ pick: [names: string[]] }>()
const store = useInvestigation()
const report = computed(() => combinationsReport(store.query, store.options))
const delta = computed(() => report.value.base.gap)
const domain = computed(() =>
  Math.max(
    1,
    ...[...report.value.single, report.value.base].map((r) => Math.ceil(Math.abs(r.gap ?? 0) * 2) / 2),
  ),
)
const project = (value: number | null) => (value === null ? null : 50 + (45 * value) / domain.value)
const start = computed(() => project(delta.value))
const swaps = computed(() =>
  members
    .filter((n) => !baseRoster.includes(n))
    .map((name, i) => {
      const trial = report.value.single.find((r) => r.drop[0] === out.value && r.add[0] === name)!
      const x = project(trial.gap),
        x0 = start.value,
        y = 50 + i * 35
      const d =
        x !== null && x0 !== null
          ? 'M' + x0 + ' 10 C' + x0 + ' ' + y * 0.68 + ' ' + x + ' ' + y * 0.49 + ' ' + x + ' ' + y
          : null
      return { name, trial, x, y, d, active: trial.id === rosterId(props.draft) }
    }),
)
function choose(name: string) {
  // Keep an existing one-person substitution while trying a different outgoing member.
  const extra = props.draft.filter((n) => !baseRoster.includes(n))
  out.value = name
  if (extra.length === 1 && props.draft.length === 3)
    emit(
      'pick',
      baseRoster.map((n) => (n === name ? extra[0] : n)),
    )
}
</script>
<template>
  <section class="swap-preview" aria-label="单人替换图">
    <div class="swap-out">
      <small>换出</small>
      <button
        v-for="n in baseRoster"
        :key="n"
        :aria-pressed="n === out"
        :data-drop-person="n"
        @click="choose(n)"
      >
        {{ shortName(n) }}
      </button>
    </div>
    <div class="swap-grid">
      <svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
        <path class="zero" d="M50 0 V135" />
        <path v-for="row in swaps" :key="row.name" :d="row.d ?? undefined" :class="{ picked: row.active }" />
      </svg>
      <div class="swap-origin">
        <span>原名单</span><i v-if="start !== null" :style="{ left: start + '%' }" /><span>{{
          signed(delta)
        }}</span>
      </div>
      <button
        v-for="row in swaps"
        :key="row.name"
        :style="{ top: row.y + 'px' }"
        :aria-pressed="row.active"
        :data-add-person="row.name"
        :aria-label="'试换 ' + shortName(out) + ' 为 ' + row.name + '，分差 ' + signed(row.trial.gap)"
        @click="emit('pick', [...row.trial.names])"
      >
        <span>{{ shortName(row.name) }}</span
        ><i v-if="row.x !== null" :style="{ left: row.x + '%' }" /><span>{{ signed(row.trial.gap) }}</span>
      </button>
    </div>
    <div class="swap-scale">
      <span>渔业较高　−{{ domain }}</span
      ><span>0</span><span>+{{ domain }}　旅游较高</span>
    </div>
  </section>
</template>
<style scoped>
.swap-preview {
  margin: 18px 0 10px;
  --name: 76px;
}
.swap-out {
  display: flex;
  align-items: center;
  gap: clamp(13px, 3vw, 24px);
}
.swap-out button {
  padding: 6px 0;
  gap: 5px;
}
.swap-out button[aria-pressed='true'],
.swap-preview button:hover,
.swap-grid button[aria-pressed='true'] {
  color: var(--teal);
}
.swap-out button[aria-pressed='true']::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.swap-grid {
  height: 140px;
  position: relative;
  margin: 18px var(--name) 0;
}
.swap-grid svg {
  height: 100%;
  width: 100%;
  inset: 0;
  position: absolute;
}
.swap-grid path {
  fill: none;
  stroke: var(--dim);
  opacity: 0.64;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.swap-grid path.picked {
  stroke: var(--teal);
  stroke-width: 1.7;
  opacity: 1;
}
.swap-grid .zero {
  stroke: var(--line);
  stroke-dasharray: 3 4;
}
.swap-grid button,
.swap-origin {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  transform: translateY(-50%);
  height: 34px;
  font-size: 13px;
  min-width: 100%;
  color: var(--dim);
}
.swap-origin {
  top: 10px;
  color: var(--ink);
}
.swap-grid span {
  position: absolute;
  left: calc(-1 * var(--name));
  width: var(--name);
  text-align: left;
  padding-block: 7px;
}
.swap-grid span:last-child {
  left: 100%;
  text-align: right;
  font: 500 14px var(--book-mono, monospace);
}
.swap-grid i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  position: absolute;
  transform: translateX(-50%);
  transition: left 0.3s;
}
.swap-grid :is(button[aria-pressed='true'], button:hover) i {
  outline: 1px solid currentColor;
  outline-offset: 3px;
}
.swap-scale {
  display: grid;
  grid-template-columns: 1fr 16px 1fr;
  font-size: 11px;
  color: var(--muted);
  text-align: center;
  margin: 0 var(--name);
}
.swap-scale span:first-child {
  text-align: left;
}
.swap-scale span:last-child {
  text-align: right;
}
@media (max-width: 510px) {
  .swap-preview {
    --name: 56px;
  }
  .swap-grid span:last-child {
    font-size: 11px;
  }
  .swap-scale {
    margin: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .swap-grid i {
    transition: none;
  }
}
</style>
