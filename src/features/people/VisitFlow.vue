<script setup lang="ts">
import { computed, ref } from 'vue'
import { getVisits, visible } from '../../shared/data'
import { useInvestigation } from '../../shared/store'
import { zoneName, sourceName } from '../../shared/labels'
import type { Visit } from '../../shared/types'
import type { portrait } from './model'
const props = defineProps<{ person: ReturnType<typeof portrait> }>()
const emit = defineEmits<{ pick: [visits: Visit[]] }>()
const s = useInvestigation()
const hover = ref('')
const rows = computed(() => getVisits({ ...s.query, source: 'journalist', members: [props.person.name] }))
const hot = computed(
  () => hover.value || rows.value.find((v) => s.marked('visit', v.visit_id) === 'direct')?.zone,
)
const graph = computed(() => {
  const list = rows.value,
    n = list.length
  const captured = list.filter((v) => visible(v, props.person.party)),
    missed = props.person.additions.visits
  const sorted = [...new Set(list.map((v) => v.zone ?? 'unknown'))]
    .map((key) => {
      const group = list.filter((v) => (v.zone ?? 'unknown') === key)
      return { key, group, added: group.filter((v) => !visible(v, props.person.party)) }
    })
    .sort((x, y) => y.added.length - x.added.length || y.group.length - x.group.length)
  const pitch = Math.min(4, (300 - sorted.length * 29) / Math.max(n, 1))
  const band = (items: Visit[], y: number) => items.map((v, i) => ({ v, y: y + (i + 0.5) * pitch }))
  const start = band(captured, 12).concat(band(missed, 316 - pitch * missed.length))
  let y = 164 - (pitch * n + 29 * (sorted.length - 1)) / 2
  const right = sorted.map((g) => {
    const mid = y + (g.group.length * pitch) / 2
    const values = band(g.group, y)
    y += g.group.length * pitch + 29
    return { ...g, values, mid }
  })
  const end = new Map(right.flatMap((g) => g.values.map((v) => [v.v.visit_id, v.y] as const)))
  const paths = start.map(({ v, y }, i) => {
    const l = end.get(v.visit_id)!
    return { v, path: 'M0 ' + y + ' C180 ' + y + ' 154 ' + l + ' 380 ' + l, old: i < captured.length }
  })
  return {
    captured,
    missed,
    right,
    paths,
    pitch,
    top: Math.max(14, 12 + (pitch * captured.length) / 2),
    bottom: Math.min(314, 316 - (pitch * missed.length) / 2),
  }
})
</script>
<template>
  <div class="flow-wrap">
    <div v-if="rows.length" class="flowbox">
      <div
        v-for="(part, i) in [graph.captured, graph.missed]"
        :key="i"
        class="origin"
        :class="{ fresh: i }"
        :style="{ top: ((i ? graph.bottom : graph.top) / 328) * 100 + '%' }"
      >
        <strong>{{ part.length }}</strong
        ><span>{{ i ? '记者新增' : sourceName[person.party] + '可见' }}</span>
      </div>
      <svg
        viewBox="0 0 380 328"
        preserveAspectRatio="none"
        role="img"
        :aria-label="'到访去向，已有 ' + graph.captured.length + ' 条，新增 ' + graph.missed.length + ' 条'"
      >
        <path
          v-for="p in graph.paths"
          :key="p.v.visit_id"
          :d="p.path"
          :data-visit-thread="p.v.visit_id"
          fill="none"
          :stroke="p.old ? 'var(--book-tide)' : 'var(--book-action)'"
          :opacity="hot ? (hot === p.v.zone ? 0.89 : 0.065) : p.old ? 0.87 : 0.52"
          :stroke-width="Math.min(2, 0.8 * graph.pitch)"
        />
        <path
          v-for="group in graph.right"
          :key="group.key"
          :d="
            'M380 ' +
            (group.mid - (group.group.length * graph.pitch) / 2) +
            ' v' +
            group.group.length * graph.pitch
          "
          stroke="currentColor"
          stroke-width="2"
          opacity=".45"
        />
      </svg>
      <button
        v-for="g in graph.right"
        :key="g.key"
        class="zone"
        :style="{ top: (g.mid / 328) * 100 + '%' }"
        :class="{ active: hot === g.key }"
        :data-delta-zone="g.key"
        :aria-label="
          '高亮' + (zoneName[g.key] || g.key) + '新增 ' + g.added.length + ' / ' + g.group.length + ' 条到访'
        "
        :disabled="!g.added.length"
        @mouseenter="hover = g.key"
        @mouseleave="hover = ''"
        @focus="hover = g.key"
        @blur="hover = ''"
        @click="emit('pick', g.added)"
      >
        {{ zoneName[g.key] || g.key
        }}<span
          ><b>+{{ g.added.length }}</b> / {{ g.group.length }}</span
        >
      </button>
    </div>
    <div v-else class="story-empty">当前条件下没有这个人的到访记录。</div>
    <div class="story-note">
      每条线代表一次到访。点区域，在记者版高亮该区的新增记录。右列为新增条数 / 该区域总条数。
    </div>
  </div>
</template>
<style scoped>
.flowbox {
  position: relative;
  height: clamp(285px, 33vh, 376px);
  margin: 2px 0 14px;
  --in: 85px;
  --out: 171px;
}
.flowbox svg {
  position: absolute;
  left: var(--in);
  width: calc(100% - var(--in) - var(--out));
  height: 100%;
  overflow: visible;
}
.flowbox path {
  transition: opacity 0.15s;
}
.zone,
.origin {
  transform: translateY(-50%);
  position: absolute;
}
.zone {
  width: calc(var(--out) - 11px);
  right: 0;
  justify-content: space-between;
  font-size: 13px;
  height: 26px;
}
.zone span {
  font: 12px var(--book-mono);
}
.zone b,
.zone.active {
  color: var(--book-action);
}
.origin {
  width: calc(var(--in) - 13px);
  text-align: right;
  font-size: 11px;
  color: var(--book-tide);
  line-height: 1.2;
}
.origin strong {
  display: block;
  font:
    italic 500 30px/1.1 Georgia,
    serif;
}
.fresh {
  color: var(--book-action);
}
@media (max-width: 1040px) {
  .flowbox {
    --out: 137px;
    --in: 70px;
  }
  .zone,
  .zone span {
    font-size: 11px;
  }
  .origin {
    font-size: 10px;
  }
}
@media (max-width: 480px) {
  .flowbox {
    --out: 122px;
    --in: 50px;
  }
  .zone,
  .zone span {
    font-size: 10px;
    gap: 3px;
  }
  .origin strong {
    font-size: 21px;
  }
  .flowbox svg {
    opacity: 0.9;
  }
}
</style>
