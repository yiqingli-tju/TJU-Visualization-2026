<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Lock, LockOpen, Users, Focus, ArrowUpRight } from '@lucide/vue'
import { geoMercator, geoPath } from 'd3'
import ActivityAtlas from './ActivityAtlas.vue'
import { geography } from './model'
import type { Mode } from './atlas'
import { baseRoster, useInvestigation } from '../../shared/store'
import { roleName, sourceName } from '../../shared/labels'
import { getEvidence, getVisits, basemap } from '../../shared/data'
const store = useInvestigation()
const expanded = ref<Mode | null>(null)
const preview = computed(() => geography(getVisits(store.highlightScope)))
const projection = geoMercator().center([-165.14, 39.34]).translate([142, 51]).scale(6400)
const islands = basemap.features
  .filter((f) => f.properties.kind === 'Island')
  .map((f) => geoPath(projection)(f))
function syncLink() {
  const [route, mode] = location.hash.split('/')
  expanded.value = route === '#activities' ? (mode === 'meetings' || mode === 'compare' ? mode : 'map') : null
}
function toggleAtlas(on: boolean) {
  expanded.value = on ? 'map' : null
  const next = on ? '#activities' : location.pathname + location.search
  history.replaceState(history.state, '', next)
}
onMounted(() => {
  syncLink()
  window.addEventListener('hashchange', syncLink)
})
onUnmounted(() => window.removeEventListener('hashchange', syncLink))
const metrics = [
  ['stances', '参与', '会议参与关系数，按委员与讨论、计划之间的边计数'],
  ['meetings', '场次', '有委员参与记录的不同场次，合计按场次去重'],
  ['trips', '行程', '当前可见的行程数，包括没有可见地点的行程'],
  ['visits', '到访', '按来源过滤后的到访关系数'],
] as const
const timeMetrics = [
  ['discussions', '讨论', '讨论参与记录数'],
  ['plans', '计划', '计划参与记录数'],
  ['coveredMinutes', '推断', '记录开始到推断结束，按人合并后的分钟数'],
  ['observedMinutes', '观测', '首末可见到访按人合并后的分钟数'],
] as const
const timeAvailable = computed(() => store.summary.coveredMinutes !== null)
const timeMode = computed(() => timeAvailable.value && store.state.activityMode === 'time')
const columns = computed(() => (timeMode.value ? timeMetrics : metrics))
const max = computed(() => Math.max(1, ...store.profiles.map((m) => m.stances)))
const marker = (name: string) => {
  const roster = store.state.roster
  if (!roster) return ''
  if (roster.includes(name)) return baseRoster.includes(name) ? '留' : '入'
  return baseRoster.includes(name) ? '出' : ''
}
</script>
<template>
  <section class="panel activities" aria-labelledby="activities-heading">
    <div class="panel-head">
      <h2 id="activities-heading">
        <Users />委员活动<span class="label">{{ sourceName[store.state.source] }}</span>
      </h2>
      <div class="row">
        <div v-if="timeAvailable" class="seg">
          <button :aria-pressed="!timeMode" @click="store.change('显示活动计数', { activityMode: 'counts' })">
            计数
          </button>
          <button
            :aria-pressed="timeMode"
            @click="store.change('查看行程覆盖时间', { activityMode: 'time' })"
          >
            时间
          </button>
        </div>
        <button
          class="lock"
          :class="{ accent: store.state.lock }"
          :disabled="!store.state.lock && !store.summary.trips"
          @click="store.toggleLock()"
        >
          <Lock v-if="store.state.lock" /><LockOpen v-else />{{ store.state.lock ? '解除锁定' : '锁定行程' }}
        </button>
      </div>
    </div>
    <button type="button" class="atlas-entry" aria-label="展开活动图谱" @click="toggleAtlas(true)">
      <svg viewBox="0 0 275 102" aria-hidden="true">
        <path
          v-for="(d, i) in islands"
          :key="i"
          :d="d ?? ''"
          fill="#98d9c2"
          stroke="#daf7dc"
          stroke-width="1"
        />
        <g
          v-for="c of preview.cities"
          :key="c.id"
          :transform="'translate(' + projection([c.lon, c.lat]) + ')'"
        >
          <circle :r="3 + Math.sqrt(c.visits.length) * 0.48" fill="#e9fff5" opacity=".42" />
          <circle
            :r="1 + Math.sqrt(c.visits.length) * 0.28"
            fill="#fdc089"
            stroke="white"
            stroke-width="1.3"
          />
        </g>
      </svg>
      <b>展开活动图谱 <ArrowUpRight /></b><span>出行地图 · 会议与时间 · 遗漏对照</span>
    </button>
    <div class="activity-grid column-labels" :class="{ time: timeMode }">
      <span>委员</span><span v-for="m in columns" :key="m[0]" :title="m[2]">{{ m[1] }}</span>
    </div>
    <button
      v-for="p in store.profiles"
      :key="p.name"
      :data-member="p.name"
      class="activity-grid person"
      :class="{ time: timeMode }"
      :aria-pressed="store.state.focus === p.name"
      :data-mark="store.marked('member', p.name) ?? undefined"
      :data-hover="store.isHovered('member', p.name) || undefined"
      @mouseenter="store.hover({ kind: 'member', id: p.name })"
      @mouseleave="store.hover(null)"
      @click="store.focus(store.state.focus === p.name ? null : p.name)"
    >
      <span class="person-name">
        <Focus v-if="store.state.focus === p.name" />{{ p.name }}
        <em v-if="marker(p.name)" class="roster-mark">{{ marker(p.name) }}</em>
        <small v-else-if="getEvidence('member', p.name)?.role !== 'Member'">{{
          roleName[getEvidence('member', p.name)!.role]
        }}</small>
      </span>
      <template v-for="m in columns" :key="m[0]">
        <span v-if="m[0] === 'stances'" class="activity-bar"
          ><i><b :style="{ width: (100 * p.stances) / max + '%' }"></b></i>{{ p.stances }}</span
        >
        <span v-else>{{ p[m[0]] }}</span>
      </template>
    </button>
    <div class="activity-grid totals" :class="{ time: timeMode }" data-testid="totals">
      <span>{{ timeMode ? '合计' : '合计（场次去重）' }}</span
      ><span v-for="m in columns" :key="m[0]">{{ store.summary[m[0]] }}</span>
    </div>
    <div v-if="timeMode" class="activity-info">
      讨论与计划按参与记录计数。推断区间、首末观测跨度分别按人去重，单位为分钟。
    </div>
    <div v-else class="between activity-info">
      <span>无可见到访的行程 {{ store.summary.trips - store.summary.tripsWithVisits }} 次</span>
      <span v-if="store.state.lock"
        >可见 {{ store.summary.trips }} / 锁定 {{ store.state.lock.ids.length }} 次</span
      >
      <span v-else>点击委员查看明细</span>
    </div>
  </section>
  <Teleport to="body">
    <ActivityAtlas v-if="expanded" :start="expanded" @close="toggleAtlas(false)" />
  </Teleport>
</template>

<style scoped>
.atlas-entry {
  display: flex;
  position: relative;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  border-radius: 9px;
  overflow: hidden;
  background: linear-gradient(108deg, #0b4947, #157572);
  color: #fff;
  margin-top: 10px;
  min-height: 59px;
  padding: 9px 16px;
  isolation: isolate;
}
.atlas-entry::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(#fff1 1px, transparent 1px), linear-gradient(90deg, #fff1 1px, transparent 1px);
  background-size: 22px 22px;
  z-index: -2;
  mask-image: linear-gradient(90deg, transparent 20%, #000);
}
.atlas-entry > svg {
  position: absolute;
  width: min(55%, 300px);
  height: auto;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  z-index: -1;
  mask-image: linear-gradient(90deg, transparent 0%, #000 35%);
  transition: transform 0.25s;
}
.atlas-entry:hover > svg {
  transform: translateY(-50%) scale(1.08);
}
.atlas-entry b {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
}
.atlas-entry span {
  font-size: 11px;
  color: #cfebe5;
}
.activities .person[data-mark='related'] {
  background: #ebf3ff;
  color: #255a88;
  box-shadow: inset 3px 0 #3574a5;
}
@media (max-width: 450px) {
  .atlas-entry > svg {
    right: -35px;
    opacity: 0.72;
  }
  .atlas-entry {
    padding-left: 11px;
  }
}
</style>
