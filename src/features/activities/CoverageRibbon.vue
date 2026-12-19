<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRight } from '@lucide/vue'
import { coverageBands, type CoverageKind } from './model'
import { dateLabel, useAtlas } from './atlas'
import { sourceName, shortName } from '../../shared/labels'
const a = useAtlas()
const bands = computed(() => (a.compare ? coverageBands(a.compare) : []))
const statuses: { key: CoverageKind; label: string }[] = [
  { key: 'none', label: '地点全缺' },
  { key: 'partial', label: '部分缺失' },
  { key: 'equal', label: '到访齐全' },
]
const maxLen = computed(() => Math.max(1, ...bands.value.map((b) => b.items.length)))
const entries = computed(() => bands.value.flatMap((b) => b.items))
type Entry = (typeof entries.value)[number]
const preview = ref<string | null>(null)
const inspected = computed(() => (a.pane.kind === 'trip' ? a.pane.id : null))
const item = computed(() => entries.value.find((e) => e.id === (preview.value ?? inspected.value)))
const totals = computed(() =>
  statuses.map((s) => ({ ...s, count: bands.value.reduce((n, b) => n + b.counts[s.key], 0) })),
)
function showCategory(key: CoverageKind, label: string) {
  const ids = entries.value.filter((e) => e.kind === key).map((e) => e.id)
  if (ids.length) a.list(label, ids, true)
}
function inspect(e: Entry) {
  preview.value = e.id
  a.hover('trip', e.id)
}
function clear() {
  preview.value = null
  a.clearHover()
}
function activate(e: Entry) {
  clear()
  a.openTrip(e.journey)
}
function move(e: KeyboardEvent) {
  const current = e.currentTarget as HTMLElement
  const next = e.key === 'ArrowRight' ? current.nextElementSibling : current.previousElementSibling
  if (next instanceof HTMLElement) next.focus()
}
function description(e: Entry) {
  return [
    e.journey.trip.person_id,
    e.id,
    e.start.slice(5, 16),
    sourceName[a.reference] + ' ' + e.before + ' 条，记者版 ' + e.after + ' 条',
  ].join(' · ')
}
watch(() => a.reference, clear)
</script>
<template>
  <div class="tape" aria-label="逐趟比较到访覆盖">
    <div class="tape-tools oa-line">
      <div class="keys">
        <button
          v-for="s in totals"
          :key="s.key"
          :disabled="s.count === 0"
          :title="'定位' + s.label + '的行程'"
          :data-status="s.key"
          @click="showCategory(s.key, s.label)"
        >
          <i :class="s.key" />{{ s.label }} <b>{{ s.count }}</b>
        </button>
      </div>
      <span class="oa-hint">每格一趟，行内按开始时间排序</span>
    </div>
    <div class="band" v-for="b in bands" :key="b.name" :data-band="b.name">
      <button
        class="who"
        :class="{ lit: a.focus === b.name || a.hovered('member', b.name) }"
        @click="a.selectPerson(b.name)"
        @pointerenter="a.hover('member', b.name)"
        @pointerleave="a.clearHover()"
      >
        <strong>{{ shortName(b.name) }}</strong>
        <span>{{ b.items.length }} 次</span>
      </button>
      <div class="space">
        <div class="series" :style="{ gridTemplateColumns: 'repeat(' + maxLen + ', minmax(0,1fr))' }">
          <button
            v-for="e in b.items"
            :key="e.id"
            :data-coverage="e.kind"
            :data-coverage-id="e.id"
            :class="[e.kind, { lit: a.hovered('trip', e.id), dim: a.highlighted && !a.marked('trip', e.id) }]"
            :aria-label="description(e)"
            :aria-pressed="inspected === e.id"
            @click="activate(e)"
            @pointerenter="inspect(e)"
            @focus="inspect(e)"
            @blur="clear"
            @pointerleave="clear"
            @keydown.left.prevent="move"
            @keydown.right.prevent="move"
          ></button>
        </div>
      </div>
      <div class="tails">
        <span
          >全缺 <b>{{ b.counts.none }}</b></span
        ><span
          >部分 <b>{{ b.counts.partial }}</b></span
        >
      </div>
    </div>
    <div class="tape-note">
      <template v-if="item">
        <b>{{ item.id }}</b>
        <span
          >{{ shortName(item.journey.trip.person_id) }} · {{ dateLabel(item.start) }}
          {{ item.start.slice(11, 16) }}</span
        >
        <strong
          >{{ sourceName[a.reference] }} {{ item.before }} <ArrowRight /> 记者版 {{ item.after }} 条</strong
        >
      </template>
      <span v-else-if="!entries.length">这个范围内没有可对照的行程。</span>
      <span v-else
        >{{
          a.scope.places ? '仅比较筛选地点内的到访。' : ''
        }}点色格核对单次行程，点图例查看同类记录。格宽不表示时长。</span
      >
    </div>
  </div>
</template>
<style scoped>
.tape {
  --empty: #ab381f;
  --part: #f3ac72;
  --equal: #388579;
  display: flex;
  flex-direction: column;
  gap: 13px;
  margin-top: 10px;
}
:global(.oa[data-skin='night'] .tape) {
  --empty: #ff975c;
  --part: #87664f;
  --equal: #6dd8cc;
}
.keys,
.keys button,
.tape-note,
.tape-note strong,
.tails,
.who {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.keys {
  gap: 20px;
}
.keys button {
  font-size: 12px;
  gap: 6px;
}
.keys button:hover,
.who:hover {
  color: var(--oa-accent);
}
.keys i {
  display: inline-block;
  width: 11px;
  height: 11px;
}
.none {
  background: var(--empty);
}
.partial {
  background: var(--part);
}
.equal {
  background: var(--equal);
}
.band {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr) 133px;
  align-items: center;
  gap: 18px;
}
.who {
  justify-content: space-between;
  font-size: 13px;
  align-self: stretch;
}
.who.lit {
  color: var(--oa-accent);
}
.who span,
.tails {
  font-size: 12px;
  color: var(--oa-muted);
}
.tails {
  justify-content: space-between;
}
.tails b {
  color: var(--oa-ink);
}
.space {
  min-width: 0;
}
.series {
  display: grid;
  height: clamp(27px, 3.8vh, 44px);
  gap: clamp(1px, 0.16vw, 2px);
}
.series button {
  height: 100%;
  width: 100%;
  border-radius: 1px;
  position: relative;
}
.series .dim {
  opacity: 0.38;
}
.series button:is(:focus-visible, .lit, [aria-pressed='true']) {
  outline: 2px solid var(--oa-ink);
  outline-offset: 1px;
  opacity: 1;
  z-index: 1;
}
.series button[aria-pressed='true']::after {
  content: '';
  position: absolute;
  top: -7px;
  border-top: 5px solid var(--oa-ink);
  border-inline: 4px solid transparent;
}
.tape-note {
  font-size: 12px;
  color: var(--oa-muted);
  border-top: var(--oa-rule);
  padding-top: 10px;
  min-height: 35px;
}
.tape-note b {
  font: 600 13px var(--oa-mono);
  color: var(--oa-ink);
}
.tape-note strong {
  margin-left: 8px;
  color: var(--oa-accent);
}
.tape-note svg {
  width: 14px;
  height: 14px;
}
@media (max-width: 950px) {
  .band {
    grid-template-columns: 98px 1fr 106px;
    gap: 12px;
  }
  .tape {
    gap: 10px;
  }
}
@media (max-width: 640px) {
  .band {
    grid-template-columns: 1fr 1fr;
    gap: 5px;
  }
  .who {
    justify-content: flex-start;
  }
  .space {
    grid-area: 2/1/2/3;
  }
  .tails {
    justify-content: flex-end;
    font-size: 11px;
  }
  .keys {
    gap: 9px;
  }
  .tape-tools .oa-hint {
    font-size: 11px;
  }
  .series {
    height: 28px;
    gap: 1px;
  }
}
</style>
