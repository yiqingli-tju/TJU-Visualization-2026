<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { members } from '../../shared/store'
import { signed, shortName } from '../../shared/labels'
import type { RosterTrial } from './rosters'

const props = defineProps<{
  rows: RosterTrial[]
  active: string
  original: string
  showAll: boolean
  hoverId?: string
}>()
const emit = defineEmits<{ apply: [r: RosterTrial]; hover: [id: string] }>()
const container = ref<HTMLDivElement>()
const width = ref(710)
let mo: ResizeObserver | undefined
onMounted(() => {
  mo = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width) width.value = Math.max(250, entry.contentRect.width)
  })
  mo.observe(container.value!)
})
onBeforeUnmount(() => mo?.disconnect())
// 在分差的真实横坐标上避让，密集同分时全图统一缩小。
const height = 240
const bound = computed(() =>
  Math.max(0.25, Math.ceil(4 * Math.max(...props.rows.map((r) => Math.abs(r.gap ?? 0)))) / 4),
)
const pad = 25
const x = (gap: number) => pad + (width.value - 2 * pad) * (0.5 + gap / (2 * bound.value))
const points = computed(() => {
  const placed: { row: RosterTrial; x: number; y: number }[] = []
  for (let r = width.value < 500 ? 11 : 17; r >= 4; r--) {
    placed.length = 0
    let ok = true
    for (const row of props.rows) {
      if (row.gap === null) continue
      const mid = x(row.gap)
      const near = placed.filter((p) => Math.abs(p.x - mid) < r * 2 + 2)
      const ys = [
        0,
        ...near.flatMap((p) => {
          const dy = Math.sqrt(Math.max(0, (r * 2 + 2) ** 2 - (mid - p.x) ** 2))
          return [p.y + dy, p.y - dy]
        }),
      ].sort((a, b) => Math.abs(a) - Math.abs(b))
      const y = ys.find((y) => near.every((p) => Math.hypot(p.x - mid, p.y - y) >= r * 2 + 1.999))
      if (y === undefined || Math.abs(y) + r > height / 2) {
        ok = false
        break
      }
      placed.push({ row, x: mid, y })
    }
    if (ok) return { items: placed, r }
  }
  return { items: [], r: 4 }
})
const mark = (i: number, r: number) => ({
  cx: r * Math.sin((i * Math.PI) / 3),
  cy: -r * Math.cos((i * Math.PI) / 3),
})
const label = (r: RosterTrial) => r.names.map(shortName).join('、') + '　' + signed(r.gap)
const base = computed(() => points.value.items.find((p) => p.row.id === props.original))
const active = computed(() => points.value.items.find((p) => p.row.id === (props.hoverId || props.active)))
const arc = computed(() => {
  const a = base.value,
    b = active.value
  if (!a || !b || a === b || Math.abs(a.x - b.x) < points.value.r * 2) return null
  const top = -150
  return {
    x: (a.x + b.x) / 2,
    y: top,
    d: 'M ' + a.x + ' ' + a.y + ' C ' + a.x + ' ' + top + ' ' + b.x + ' ' + top + ' ' + b.x + ' ' + b.y,
    diff: b.row.gap! - a.row.gap!,
  }
})
function shade(r: RosterTrial) {
  return r.gap === null || !r.gap ? 'var(--book-ink)' : r.gap > 0 ? 'var(--tour)' : 'var(--fish)'
}
</script>
<template>
  <div class="constellation" ref="container">
    <svg
      :viewBox="'0 -163 ' + width + ' 319'"
      role="group"
      aria-label="二十份名单按分差排列，纵向只为了避让。可点击任意一份模拟。"
    >
      <path :d="'M' + pad + ' 0H' + (width - pad)" stroke="var(--thread)" />
      <path
        :d="'M' + width / 2 + ' -120V122'"
        stroke="var(--book-muted)"
        stroke-dasharray="3 4"
        opacity=".6"
      />
      <g
        v-for="v of [-bound, -bound / 2, 0, bound / 2, bound]"
        :key="v"
        :transform="'translate(' + x(v) + ' 136)'"
      >
        <path stroke="var(--book-muted)" d="M0 -12V-6" />
        <text y="8">{{ Number(v.toFixed(3)) }}</text>
      </g>
      <g v-if="arc" class="comparison-arc">
        <path :d="arc.d" stroke="var(--book-action)" stroke-width="1.6" fill="none" stroke-dasharray="4 3" />
        <text :x="arc.x" :y="arc.y + 4">Δ {{ signed(arc.diff) }}</text>
      </g>
      <line
        v-if="active"
        :x1="active.x"
        :x2="active.x"
        :y1="active.y"
        y2="121"
        stroke="var(--book-muted)"
        stroke-dasharray="2 3"
      />
      <g
        v-for="p in points.items"
        :key="p.row.id"
        :transform="'translate(' + p.x + ' ' + p.y + ')'"
        class="ball"
        :style="{ color: shade(p.row) }"
        :opacity="
          p === active ||
          p.row.id === original ||
          p.row.id === props.active ||
          showAll ||
          p.row.drop.length === 1
            ? 1
            : 0.29
        "
        role="button"
        tabindex="0"
        :data-glyph="p.row.id"
        :aria-label="'图中名单 ' + label(p.row)"
        :aria-pressed="p.row.id === props.active"
        @pointerenter="emit('hover', p.row.id)"
        @pointerleave="emit('hover', '')"
        @focus="emit('hover', p.row.id)"
        @blur="emit('hover', '')"
        @click="emit('apply', p.row)"
        @keydown.enter.prevent="emit('apply', p.row)"
        @keydown.space.prevent="emit('apply', p.row)"
      >
        <title>{{ label(p.row) }}</title>
        <circle
          v-if="p === active"
          :r="points.r + 3.5"
          stroke="currentColor"
          fill="none"
          stroke-width="1.25"
          pointer-events="none"
        />
        <circle
          :r="points.r"
          :fill="p.row.id === props.active ? 'currentColor' : 'var(--book-bg)'"
          stroke="currentColor"
          :stroke-width="p === active || p.row.id === original ? 2.5 : 1.2"
          :stroke-dasharray="p.row.id === original ? '3 1.6' : undefined"
        />
        <circle
          v-for="(n, i) of members"
          :key="n"
          v-bind="mark(i, points.r * 0.57)"
          :r="points.r * 0.184"
          :fill="p.row.id === props.active ? 'var(--book-bg)' : 'currentColor'"
          :opacity="p.row.names.includes(n) ? 1 : 0.11"
        />
      </g>
    </svg>
    <details v-if="rows.some((r) => r.gap === null)" class="unrated">
      <summary>{{ rows.filter((r) => r.gap === null).length }} 份名单不可比 · 展开核查</summary>
      <button
        v-for="r of rows.filter((t) => t.gap === null)"
        :key="r.id"
        @click="emit('apply', r)"
        :title="label(r)"
      >
        {{ r.names.map(shortName).join(' / ') }}
      </button>
    </details>
  </div>
</template>
<style scoped>
.constellation {
  width: 100%;
  min-width: 0;
}
svg {
  display: block;
  width: 100%;
  overflow: visible;
}
text {
  fill: var(--book-muted);
  text-anchor: middle;
  font: 11px var(--book-mono);
}
.comparison-arc text {
  font-weight: 680;
  fill: var(--book-action);
  paint-order: stroke;
  stroke-width: 4px;
  stroke: var(--book-bg);
}
.ball {
  cursor: pointer;
}
.ball:hover {
  opacity: 1;
}
.unrated {
  font-size: 12px;
  color: var(--book-muted);
  max-height: 100px;
  overflow: auto;
}
.unrated button {
  margin-right: 10px;
  padding-block: 4px;
}
</style>
