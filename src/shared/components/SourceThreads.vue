<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInvestigation } from '../store'
import type { Stance } from '../types'
import { shortName, sourceName } from '../labels'
import { visible } from '../data'

const emit = defineEmits<{ trace: [] }>()
const s = useInvestigation()
const rows = computed(() => s.comparison.find((c) => c.source === 'journalist')!.rows)
const names = ['Carol Limpet', 'Simone Kat', 'Seal', 'Ed Helpsford', 'Teddy Goldstein', 'Tante Titan']
const keys = ['only-f', 'both', 'only-t', 'journalist'] as const
const labels = ['仅渔业方', '双方共有', '仅旅游方', '两方均缺']
type Bucket = (typeof keys)[number]
const bucket = (r: Stance): Bucket =>
  r.in_FILAH ? (r.in_TROUT ? 'both' : 'only-f') : r.in_TROUT ? 'only-t' : 'journalist'
const highlighted = computed(() =>
  s.state.highlight.some((r) => r.kind === 'stance' && s.marked('stance', r.id) === 'direct'),
)
const pointer = ref('')
const pinned = computed(
  () =>
    pointer.value ||
    s.state.focus ||
    (s.state.source === 'journalist' && !highlighted.value ? 'journalist' : ''),
)
// 两侧各组留最小弧长供标签落位。计数看连线条数与端点读数，不能从弧长换算。
const deg = (x: number) => (x * Math.PI) / 180
function pt(angle: number, r: number) {
  return [r * Math.cos(deg(angle)), r * Math.sin(deg(angle))]
}
function half<T extends string>(order: readonly T[], which: (r: Stance) => T, left: boolean) {
  const groups = order.map((id) => rows.value.filter((r) => which(r) === id))
  const padding = left ? 6 : 5
  const total = groups.reduce((sum, g) => sum + g.length, 0)
  const units = total ? (149 - (groups.length - 1) * padding - groups.length * 8) / total : 0
  let start = -74.5
  const points = new Map<string, number>()
  const spans = order.map((name, i) => {
    const g = groups[i]
    const len = 8 + units * g.length
    const angle = (k: number) => (left ? 180 - k : k)
    const a = angle(start),
      b = angle(start + len)
    g.forEach((r, j) => points.set(r.stance_id, angle(start + (len * (j + 0.5)) / g.length)))
    start += len + padding
    const [x, y] = pt((a + b) / 2, 242)
    return {
      name,
      group: g,
      n: g.length,
      x,
      y,
      arc: 'M' + pt(a, 222) + ' A222 222 0 0 ' + (left ? 0 : 1) + ' ' + pt(b, 222),
    }
  })
  return { points, spans }
}
const diagram = computed(() => {
  const left = half(keys, bucket, true)
  const right = half(names, (r) => r.participant, false)
  const filaments = rows.value.map((r) => {
    const id = r.stance_id,
      src = bucket(r)
    const l = left.points.get(id)!,
      t = right.points.get(id)!
    const [x, y] = pt(l, 204)
    const [u, v] = pt(t, 204)
    const bend = (r.meeting_no - 8.5) * 9
    return {
      r,
      id,
      src,
      x,
      y,
      u,
      v,
      path:
        'M' +
        x +
        ',' +
        y +
        ' C' +
        (x + 163) +
        ',' +
        (y * 0.6 + bend) +
        ' ' +
        (u - 178) +
        ',' +
        (v * 0.6 - bend) +
        ' ' +
        u +
        ',' +
        v,
    }
  })
  return { left: left.spans, right: right.spans, filaments }
})
function lit(r: Stance) {
  if (pinned.value) return r.participant === pinned.value || bucket(r) === pinned.value
  if (highlighted.value) return s.marked('stance', r.stance_id) === 'direct'
  if (s.state.missing) return !visible(r, s.state.source)
  return visible(r, s.state.source)
}
const caption = computed(() => {
  if (pointer.value || s.state.focus) return '每条曲线代表一条委员参与记录'
  if (highlighted.value) return '高亮选中的参与记录'
  if (s.state.missing) return '高亮记者版补回的参与记录'
  if (pinned.value === 'journalist') return '每条曲线代表一条委员参与记录'
  return '高亮' + sourceName[s.state.source] + '可见的记录 · 数字为记者版总数'
})
function openBucket(b: Bucket) {
  const selected = rows.value.filter((r) => bucket(r) === b)
  if (!selected.length) return
  const missing = b === 'journalist'
  const source = missing ? 'union' : 'journalist'
  s.change('从来源关系回查 · ' + labels[keys.indexOf(b)], {
    source,
    tab: 'stance',
    search: '',
    focus: null,
    missing,
    recordId: selected[0].stance_id,
    highlight: selected.map((r) => ({ kind: 'stance', id: r.stance_id })),
  })
  emit('trace')
}
function setMember(name: string) {
  const excluded = s.state.filters.members.length && !s.state.filters.members.includes(name)
  if (excluded) return
  s.focus(s.state.focus === name ? null : name)
}
defineExpose({ openBucket })
</script>

<template>
  <div class="filaments" @mouseleave="pointer = ''">
    <svg
      viewBox="-392 -281 784 562"
      role="group"
      aria-label="来源与委员的对应关系，一条线代表一条记者版参与记录"
    >
      <circle
        v-for="r in [202, 213, 234]"
        :key="r"
        :r="r"
        fill="none"
        stroke="currentColor"
        opacity=".14"
        :stroke-dasharray="r === 234 ? '1.1 3' : 'none'"
      />
      <path
        v-for="k in 120"
        :key="'tick' + k"
        :d="'M' + pt(k * 3, 226) + 'L' + pt(k * 3, k % 5 ? 229 : 233)"
        stroke="currentColor"
        opacity=".45"
        stroke-width=".7"
      />
      <g
        v-for="l in diagram.filaments"
        :key="l.id"
        :data-filament="l.id"
        :class="['strand', l.src, { hot: lit(l.r), muted: !visible(l.r, s.state.source) && !lit(l.r) }]"
      >
        <path :d="l.path" fill="none" stroke="currentColor" />
        <circle :cx="l.x" :cy="l.y" r="1.5" fill="currentColor" />
        <circle :cx="l.u" :cy="l.v" r="1.5" fill="currentColor" />
      </g>
      <g
        v-for="(p, i) of diagram.left"
        :key="p.name"
        role="button"
        :tabindex="p.n ? 0 : -1"
        :aria-label="labels[i] + ' ' + p.n + ' 条，回查证据'"
        :class="[
          'pole',
          p.name,
          { hot: pinned === p.name || (!pinned && p.group.length && p.group.every(lit)), empty: !p.n },
        ]"
        @pointerenter="pointer = p.name"
        @pointerleave="pointer = ''"
        @focus="pointer = p.name"
        @blur="pointer = ''"
        @click="openBucket(p.name)"
        @keydown.enter.prevent="openBucket(p.name)"
        @keydown.space.prevent="openBucket(p.name)"
      >
        <path :d="p.arc" fill="none" stroke="currentColor" stroke-width="4" />
        <g :transform="'translate(' + p.x + ',' + p.y + ')'">
          <path d="M-23 0H0" stroke="currentColor" />
          <circle r="3.5" fill="currentColor" />
          <text :data-bucket="p.name" x="-30" y="5" text-anchor="end">
            {{ labels[i] }}
            <tspan dx="6">{{ p.n }}</tspan>
          </text>
        </g>
      </g>
      <g
        v-for="p of diagram.right"
        :key="p.name"
        role="button"
        :tabindex="s.state.filters.members.length && !s.state.filters.members.includes(p.name) ? -1 : 0"
        :class="[
          'pole',
          {
            hot:
              pinned === p.name ||
              s.marked('member', p.name) ||
              (pinned === 'journalist' && p.n && p.group.every((r) => bucket(r) === 'journalist')),
            empty: !p.n,
          },
        ]"
        :aria-label="'聚焦 ' + p.name + '，' + p.n + ' 条参与记录'"
        :aria-pressed="s.state.focus === p.name"
        @pointerenter="pointer = p.name"
        @pointerleave="pointer = ''"
        @focus="pointer = p.name"
        @blur="pointer = ''"
        @click="setMember(p.name)"
        @keydown.enter.prevent="setMember(p.name)"
        @keydown.space.prevent="setMember(p.name)"
      >
        <path :d="p.arc" fill="none" stroke="currentColor" stroke-width="4" />
        <g :transform="'translate(' + p.x + ',' + p.y + ')'">
          <path d="M0 0H19" stroke="currentColor" />
          <circle r="3.5" fill="currentColor" />
          <text :data-endpoint="p.name" x="25" y="5">
            {{ shortName(p.name) }}
            <tspan dx="6">{{ p.n }}</tspan>
          </text>
        </g>
      </g>
      <text class="dial-label" text-anchor="middle" y="-254">O C E A N U S　·　M C 2</text>
      <text class="dial-label" text-anchor="middle" y="265">{{ caption }}</text>
    </svg>
  </div>
</template>

<style scoped>
.filaments {
  color: var(--book-ink);
  min-width: 0;
}
svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
.strand {
  color: var(--book-tide);
  opacity: 0.27;
  pointer-events: none;
  transition: opacity 0.15s;
}
.strand.both {
  color: var(--book-ink);
}
.strand.muted {
  opacity: 0.07;
}
.strand.hot {
  color: var(--book-action);
  opacity: 0.75;
  stroke-width: 1.28;
}
.pole {
  cursor: pointer;
  color: var(--book-ink);
}
.pole.hot,
.pole:hover {
  color: var(--book-action);
}
.pole.empty {
  opacity: 0.45;
}
.pole text {
  fill: currentColor;
  font:
    570 17px system-ui,
    sans-serif;
}
.pole text tspan {
  font:
    650 16px ui-monospace,
    monospace;
}
.pole.hot text {
  font-weight: 720;
}
.dial-label {
  fill: var(--book-muted);
  letter-spacing: 0.15em;
  font:
    12px ui-monospace,
    monospace;
}
@media (max-width: 620px) {
  .pole text {
    font-size: 21px;
  }
  .pole text tspan {
    font-size: 19px;
  }
  .dial-label {
    font-size: 16px;
  }
}
</style>
