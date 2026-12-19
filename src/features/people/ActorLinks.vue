<script setup lang="ts">
import { computed, ref } from 'vue'
import { shortName, topicName } from '../../shared/labels'
import { visible } from '../../shared/data'
import type { Query, Stance } from '../../shared/types'
import type { ItemGraph } from './actors'
const props = defineProps<{ graph: ItemGraph; active: string; source: Query['source'] }>()
const emit = defineEmits<{ pick: [r: Stance, rows: Stance[]] }>()
const hover = ref('')
const nodes = computed(() =>
  [props.graph.members, props.graph.organizations].flatMap((part, k) =>
    part.map((p, j) => {
      const t = part.length === 1 ? 0.5 : j / (part.length - 1)
      const angle = (t - 0.5) * Math.PI * 0.77
      const y = 50 + 46 * Math.sin(angle)
      const x = k ? 59 + 15 * Math.cos(angle) : 33 - 16 * Math.cos(angle)
      return {
        ...p,
        x,
        y,
        role: k ? 'org' : 'member',
        label: k ? p.name : shortName(p.name),
        short: k
          ? p.name
              .split(' ')
              .map((w) => w[0])
              .join('')
          : shortName(p.name),
        selected: p.rows.some((r) => r.item_id === props.active),
      }
    }),
  ),
)
const mid = computed(() =>
  props.graph.events.map((e, i, ev) => {
    const t = ev.length === 1 ? 0.5 : i / (ev.length - 1)
    return { ...e, x: 46 + (e.kind === 'plan' ? 1 : -1) * 2.1, y: 5 + 90 * t }
  }),
)
const links = computed(() =>
  mid.value
    .flatMap((e) =>
      e.rows.map((r) => {
        const node = nodes.value.find((p) => p.name === r.participant)!
        const x = (node.x + e.x) / 2
        const d =
          'M' + node.x + ' ' + node.y + ' C' + x + ' ' + node.y + ' ' + x + ' ' + e.y + ' ' + e.x + ' ' + e.y
        const show = hover.value
          ? hover.value === r.participant || hover.value === e.id
          : e.id === props.active
        return { r, node, d, show, muted: !visible(r, props.source) }
      }),
    )
    .sort((a, b) => Number(a.show) - Number(b.show)),
)
function artist(n: (typeof nodes.value)[number]) {
  const found = n.rows.find((r) => r.item_id === props.active) ?? n.rows[0]
  emit('pick', found, n.rows)
}
</script>
<template>
  <div class="graph" @mouseleave="hover = ''">
    <div class="role-label"><span>委员</span><span>讨论和计划</span><span>组织</span></div>
    <div class="arcs">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path
          v-for="edge in links"
          :key="edge.r.stance_id"
          :data-actor-path="edge.r.stance_id"
          :d="edge.d"
          :class="{ on: edge.show, absent: edge.muted, org: edge.node.role === 'org' }"
        />
      </svg>
      <button
        v-for="n in nodes"
        :key="n.name"
        :data-actor="n.name"
        class="node"
        :class="[n.role, { selected: n.selected }]"
        :style="{ left: n.x + '%', top: n.y + '%' }"
        @pointerenter="hover = n.name"
        @pointerleave="hover = ''"
        @click="artist(n)"
        :aria-label="n.name + '，同项出现 ' + n.count + ' 次'"
        :title="n.name + ' · ' + n.count + ' 项'"
      >
        <i :style="{ width: 9 + 3 * Math.sqrt(n.count) + 'px' }"></i>
        <b>{{ n.label }}</b
        ><small>{{ n.short }}</small>
      </button>
      <button
        v-for="e in mid"
        :key="e.id"
        :data-actor-item="e.id"
        class="item-dot"
        :aria-pressed="e.id === active"
        :class="e.kind"
        :style="{ left: e.x + '%', top: e.y + '%' }"
        @pointerenter="hover = e.id"
        @pointerleave="hover = ''"
        @click="emit('pick', e.members[0], e.rows)"
        :aria-label="
          '查看第 ' + e.meeting + ' 场 ' + topicName[e.topic] + ' ' + (e.kind === 'plan' ? '计划' : '讨论')
        "
        :title="'第 ' + e.meeting + ' 场 ' + topicName[e.topic] + ' ' + (e.kind === 'plan' ? '计划' : '讨论')"
      >
        <i></i>
      </button>
    </div>
  </div>
</template>
<style scoped>
.graph {
  margin: 4px 0 15px;
}
.role-label {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  text-align: center;
  color: var(--book-muted);
  font-size: 12px;
}
.role-label span:nth-child(2) {
  transform: translateX(-12%);
}
.arcs {
  height: clamp(355px, 47vh, 553px);
  position: relative;
  margin-top: 9px;
}
.arcs svg {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  overflow: visible;
}
.arcs path {
  fill: none;
  stroke: var(--book-tide);
  stroke-width: 1.2;
  vector-effect: non-scaling-stroke;
  opacity: 0.31;
}
.arcs path.org {
  stroke: var(--book-action);
}
.arcs path.absent {
  stroke-dasharray: 4 4;
}
.arcs path.on {
  opacity: 1;
  stroke-width: 2.8;
}
.node,
.item-dot {
  position: absolute;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  transform: translate(-50%, -50%);
  color: var(--book-tide);
}
.node.org {
  color: var(--book-action);
}
.node i,
.item-dot i {
  background: var(--book-bg);
  width: 11px;
  aspect-ratio: 1;
  display: block;
  border-radius: 50%;
  border: 1.65px solid currentColor;
}
.node i {
  border-width: 2px;
}
.node.selected i,
.item-dot[aria-pressed='true'] i,
.node:hover i,
.item-dot:hover i {
  background: currentColor;
  outline: 1px solid currentColor;
  outline-offset: 3px;
}
.node b,
.node small {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  line-height: 1.25;
  font-weight: 500;
  color: var(--book-ink);
}
.node.member b {
  right: 32px;
  font: 600 clamp(14px, 1.25vw, 20px) var(--book-title);
}
.node.org b {
  left: 31px;
  width: clamp(104px, 11.2vw, 185px);
  font-size: clamp(11px, 1vw, 15px);
  text-align: left;
}
.node small {
  display: none;
}
.node:hover b,
.node.selected b,
.node.selected small {
  font-weight: 700;
  color: currentColor;
}
.item-dot {
  color: var(--book-ink);
  width: 22px;
  height: 22px;
}
.item-dot.plan i {
  border-radius: 1px;
  transform: rotate(45deg);
  width: 9px;
}
.item-dot[aria-pressed='true'] {
  color: var(--book-action);
}
@media (max-width: 1050px) and (min-width: 791px), (max-width: 560px) {
  .node.org b {
    display: none;
  }
  .node.org small {
    display: block;
    left: 29px;
  }
  .node.member b {
    font-size: 13px;
    right: 26px;
  }
}
@media (max-width: 555px) {
  .arcs {
    height: 400px;
    margin-inline: 12px 18px;
  }
  .node.member b {
    font-size: 12px;
    right: 25px;
  }
  .node.org small {
    left: 26px;
    font-size: 11px;
  }
  .item-dot {
    width: 19px;
  }
}
@media (max-width: 360px) {
  .arcs {
    margin-inline: 21px 14px;
  }
  .node.member b {
    font-size: 11px;
  }
  .node i {
    max-width: 11px;
  }
}
</style>
