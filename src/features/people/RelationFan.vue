<script setup lang="ts">
import { computed, ref } from 'vue'
import { db, getStances } from '../../shared/data'
import { useInvestigation } from '../../shared/store'
import { shortName, topicName } from '../../shared/labels'
import type { Stance } from '../../shared/types'
import { originalOrder } from './model'
const props = defineProps<{ ids: string[]; current?: string }>()
const emit = defineEmits<{ pick: [rows: Stance[], kind: 'person' | 'item' | 'topic'] }>()
const s = useInvestigation()
const rows = computed(() => originalOrder(getStances(s.highlightScope)))
const over = ref<string[]>([])
const lit = computed(() => new Set(over.value.length ? over.value : props.ids))
function preview(rs: Stance[]) {
  over.value = rs.map((r) => r.stance_id)
  if (rs.length === 1) s.hover({ kind: 'stance', id: rs[0].stance_id })
}
function clear() {
  over.value = []
  s.hover(null)
}
function choose(rs: Stance[], kind: 'person' | 'item' | 'topic') {
  clear()
  emit('pick', rs, kind)
}
const move = (e: KeyboardEvent) => {
  const el = e.currentTarget as SVGGElement
  const opts = Array.from(el.ownerSVGElement!.querySelectorAll<SVGGElement>('.event'))
  const target = opts[opts.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1)]
  target?.focus()
}
const touch = (rs: Stance[]) => rs.some((r) => lit.value.has(r.stance_id))
const compact = computed(() => {
  const { voices, labels } = layout.value
  const links = voices.flatMap((v) =>
    labels.flatMap((t) => {
      const subset = t.group.filter((p) => p.participant === v.name)
      if (!subset.length) return []
      return [
        {
          id: v.name + t.id,
          rows: subset,
          d: 'M 87 ' + v.y + ' C 155 ' + v.y + ' 145 ' + t.y + ' 226 ' + t.y,
        },
      ]
    }),
  )
  return { voices, labels, links }
})
const layout = computed(() => {
  const data = rows.value
  // 按参与者所在纵向位置的均值排议题，减少长连线交叉。
  const people = ['Teddy Goldstein', 'Simone Kat', 'Seal', 'Ed Helpsford', 'Carol Limpet', 'Tante Titan']
    .map((name) => ({ name, rows: data.filter((r) => r.participant === name) }))
    .filter((p) => p.rows.length)
  const count = people.length
  const rank = (name: string) => people.findIndex((p) => p.name === name)
  const topics = db.topics
    .map((t) => {
      const group = data.filter((r) => r.topic_id === t.topic_id)
      const weight = group.reduce((acc, r) => acc + rank(r.participant), 0) / Math.max(1, group.length)
      return { group, weight, id: t.topic_id }
    })
    .filter((t) => t.group.length)
    .sort((a, b) => a.weight - b.weight || a.id.localeCompare(b.id))
  const pts = new Map<string, { x: number; y: number }>()
  const labels = topics.map((topic, i) => {
    const size = Math.min(72, 466 / topics.length)
    const y = 257 + (i - (topics.length - 1) / 2) * size
    const x = 555 + 72 * Math.cos(((y - 257) / 465) * Math.PI)
    const ids = [...new Set(topic.group.map((r) => r.item_id))]
    const dots = ids.map((id, j) => {
      const rs = topic.group.filter((r) => r.item_id === id)
      const dot = { id, rs, x: x - 9 - 11 * (ids.length - 1 - j), y }
      pts.set(id, dot)
      return dot
    })
    return { ...topic, x, y, dots }
  })
  const paths: { id: string; path: string }[] = []
  const voices = people.map((p, i) => {
    const y = 257 + (i - (count - 1) / 2) * Math.min(112, 465 / count)
    const x = 122 + 58 * (1 - Math.cos(((y - 257) * Math.PI) / 460))
    const ordered = [...p.rows].sort((a, b) => pts.get(a.item_id)!.y - pts.get(b.item_id)!.y)
    const length = Math.min(58, ordered.length * 1.55)
    ordered.forEach((r, k) => {
      const target = pts.get(r.item_id)!
      const from = y + length * ((k + 0.5) / ordered.length - 0.5)
      const bend = (target.x - x) * 0.53
      paths.push({
        id: r.stance_id,
        path:
          'M ' +
          x +
          ' ' +
          from +
          ' C ' +
          (x + bend) +
          ' ' +
          from +
          ' ' +
          (target.x - bend) +
          ' ' +
          target.y +
          ' ' +
          target.x +
          ' ' +
          target.y,
      })
    })
    return { ...p, x, y, length }
  })
  return { voices, paths, labels }
})
</script>
<template>
  <div class="fan">
    <div class="story-line story-note">
      <span>委员 · {{ rows.length }} 条参与</span
      ><span><span class="desktop-key">○ 讨论　□ 计划　→　</span>{{ layout.labels.length }} 个议题</span>
    </div>
    <div class="fan-scroll">
      <svg
        class="desktop-net"
        viewBox="0 0 800 520"
        role="group"
        aria-label="委员通过讨论、计划联系议题。每条线代表一条参与记录。"
      >
        <path
          v-for="p of layout.paths"
          :key="p.id"
          class="thread"
          :class="{ lit: lit.has(p.id) }"
          :data-relation="p.id"
          :d="p.path"
          fill="none"
        />
        <g
          v-for="a of layout.voices"
          :key="a.name"
          :class="{ lit: touch(a.rows) }"
          role="button"
          tabindex="0"
          :aria-label="'查看 ' + a.name + ' 的参与记录'"
          @mouseenter="preview(a.rows)"
          @mouseleave="clear"
          @click="choose(a.rows, 'person')"
          @keydown.enter.prevent="choose(a.rows, 'person')"
          @keydown.space.prevent="choose(a.rows, 'person')"
        >
          <rect :x="a.x - 112" :y="a.y - 19" width="120" height="38" fill="transparent" />
          <path
            :d="'M' + a.x + ' ' + (a.y - a.length / 2) + 'v' + a.length"
            fill="none"
            stroke="currentColor"
            stroke-width="4"
            stroke-linecap="round"
          />
          <text :x="a.x - 14" :y="a.y + 5" text-anchor="end">
            {{ shortName(a.name) }}
            <tspan dx="6">{{ a.rows.length }}</tspan>
          </text>
        </g>
        <g v-for="t of layout.labels" :key="t.id">
          <path :d="'M' + t.x + ' ' + t.y + ' H648'" stroke="var(--thread)" />
          <g
            class="theme"
            :class="{ lit: touch(t.group) }"
            role="button"
            tabindex="0"
            :aria-label="'核对议题 ' + topicName[t.id]"
            @mouseenter="preview(t.group)"
            @mouseleave="clear"
            @click="choose(t.group, 'topic')"
            @keydown.enter.prevent="choose(t.group, 'topic')"
            @keydown.space.prevent="choose(t.group, 'topic')"
          >
            <rect x="644" :y="t.y - 14" width="151" height="28" fill="transparent" />
            <text x="655" :y="t.y + 5">{{ topicName[t.id] }}</text>
          </g>
          <g
            class="event"
            @keydown.left.prevent="move"
            @keydown.right.prevent="move"
            @focus="preview(d.rs)"
            @blur="clear()"
            v-for="d of t.dots"
            :key="d.id"
            :data-event="d.id"
            :class="{ lit: touch(d.rs), selected: d.rs.some((r) => r.stance_id === current) }"
            role="button"
            :tabindex="d.rs.some((r) => r.stance_id === current) ? 0 : -1"
            :aria-label="'第 ' + d.rs[0].meeting_no + ' 场 ' + topicName[t.id] + ' ' + d.id"
            :transform="'translate(' + d.x + ' ' + d.y + ')'"
            @mouseenter="preview(d.rs)"
            @mouseleave="clear"
            @click="choose(d.rs, 'item')"
            @keydown.enter.prevent="choose(d.rs, 'item')"
            @keydown.space.prevent="choose(d.rs, 'item')"
          >
            <title>
              {{ topicName[t.id] }} · 第 {{ d.rs[0].meeting_no }} 场 ·
              {{ d.rs.map((r) => r.participant).join('、') }}
            </title>
            <rect x="-5.5" y="-13" width="11" height="26" fill="transparent" />
            <circle v-if="d.rs[0].item_kind === 'discussion'" r="3.8" class="node" />
            <rect v-else x="-3.6" y="-3.6" width="7.2" height="7.2" class="node" />
            <circle
              v-if="d.rs.some((r) => r.stance_id === current)"
              r="6"
              fill="none"
              stroke="currentColor"
            />
          </g>
        </g>
      </svg>
      <svg
        class="mobile-net"
        viewBox="0 0 368 520"
        role="group"
        aria-label="委员和议题，线宽表示参与记录数。点议题展开事项。"
      >
        <path
          v-for="l of compact.links"
          :key="l.id"
          :d="l.d"
          :class="{ lit: touch(l.rows) }"
          fill="none"
          :stroke-width="Math.sqrt(l.rows.length) * 1.6"
        />
        <g
          v-for="v of compact.voices"
          :key="v.name"
          :transform="'translate(87 ' + v.y + ')'"
          role="button"
          tabindex="0"
          :aria-label="'聚焦委员 ' + v.name"
          :class="{ lit: touch(v.rows) }"
          @click="choose(v.rows, 'person')"
          @keydown.enter.prevent="choose(v.rows, 'person')"
          @keydown.space.prevent="choose(v.rows, 'person')"
        >
          <rect x="-87" y="-22" width="94" height="44" fill="transparent" />
          <circle r="5" fill="currentColor" />
          <text x="-10" y="4" text-anchor="end">{{ shortName(v.name) }} {{ v.rows.length }}</text>
        </g>
        <g
          v-for="t of compact.labels"
          :key="t.id"
          :transform="'translate(226 ' + t.y + ')'"
          role="button"
          tabindex="0"
          :data-mobile-topic="t.id"
          :aria-label="'核对议题 ' + topicName[t.id]"
          :class="{ lit: touch(t.group) }"
          @click="choose(t.group, 'topic')"
          @keydown.enter.prevent="choose(t.group, 'topic')"
          @keydown.space.prevent="choose(t.group, 'topic')"
        >
          <rect x="-6" y="-15" width="150" height="30" fill="transparent" />
          <circle r="4" fill="currentColor" />
          <text x="10" y="4">{{ topicName[t.id] }}</text>
          <text x="139" y="4" text-anchor="end">{{ t.group.length }}</text>
        </g>
      </svg>
    </div>
    <p v-if="!rows.length" class="story-empty">当前来源和筛选下没有可见表态。</p>
    <p class="story-note">
      <span class="mobile-key">线越粗，参与记录越多。点议题在下方按场次查原话。</span
      ><span class="desktop-key"
        >每个符号对应一个事项，按议题分行，行内按场次排列。点姓名、事项或议题查原文。</span
      >
    </p>
  </div>
</template>
<style scoped>
.fan {
  min-width: 0;
}
svg {
  display: block;
  width: 100%;
  max-height: 380px;
  color: var(--book-tide);
  overflow: visible;
}
.thread {
  stroke: var(--book-tide);
  stroke-width: 1;
  opacity: 0.21;
  pointer-events: none;
}
.thread.lit {
  stroke: var(--book-action);
  stroke-width: 1.85;
  opacity: 0.91;
}
g[role] {
  cursor: pointer;
}
g[role]:hover,
.lit,
.selected {
  color: var(--book-action);
}
text {
  font: 610 17px system-ui;
  fill: var(--book-ink);
}
.lit text,
g:hover > text {
  fill: currentColor;
}
tspan {
  font: 500 14px var(--book-mono);
}
.theme text {
  font-size: 15px;
}
.node {
  fill: var(--book-bg);
  stroke: currentColor;
  stroke-width: 1.3;
}
.lit .node,
.event:hover .node {
  fill: currentColor;
}
.mobile-net,
.mobile-key {
  display: none;
}
@media (max-width: 650px) {
  .desktop-net,
  .desktop-key {
    display: none;
  }
  .mobile-key {
    display: inline;
  }
  .mobile-net {
    max-height: 510px;
    display: block;
  }
  .mobile-net text {
    font-size: 13.3px;
  }
  .mobile-net path {
    stroke: var(--book-tide);
    opacity: 0.25;
  }
  .mobile-net path.lit {
    stroke: var(--book-action);
    opacity: 0.86;
  }
  .fan .story-note {
    font-size: 11px;
  }
}
</style>
