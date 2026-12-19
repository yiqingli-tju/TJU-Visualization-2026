<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Lock, LockOpen, Users, Focus, ArrowUpRight } from '@lucide/vue'
import { geoMercator, geoPath } from 'd3'
import ActivityAtlas from './ActivityAtlas.vue'
import { geography, featuredLinks } from './model'
import type { Edition, Mode } from './atlas'
import { baseRoster, useInvestigation } from '../../shared/store'
import { roleName, sourceName } from '../../shared/labels'
import { getEvidence, getVisits, basemap, db } from '../../shared/data'
const store = useInvestigation()
const expanded = ref<Mode | null>(null)
const edition = defineModel<Edition>('edition', { default: 'paper' })
// 预览与展开图使用同一来源和锁定范围。悬停只替换预览样本，不改变工作台总数。
const previewName = computed(() => (store.hovered?.kind === 'member' ? store.hovered.id : store.state.focus))
const visibleVisits = computed(() => getVisits(store.highlightScope))
const previewVisits = computed(() => {
  if (previewName.value) return visibleVisits.value.filter((v) => v.person_id === previewName.value)
  const selected = visibleVisits.value.filter((v) => store.marked('visit', v.visit_id))
  return selected.length ? selected : visibleVisits.value
})
const projection = geoMercator().fitExtent(
  [
    [53, 50],
    [497, 265],
  ],
  {
    type: 'MultiPoint',
    coordinates: db.places.filter((p) => p.lon !== null && p.lat !== null).map((p) => [p.lon!, p.lat!]),
  },
)
const preview = computed(() => {
  const map = geography(previewVisits.value)
  const cities = map.cities.map((city) => {
    const [x, y] = projection([city.lon, city.lat])!
    return { ...city, x, y, r: Math.max(2.6, Math.sqrt(city.visits.length) * 0.89) }
  })
  const city = new Map(cities.map((c) => [c.id, c]))
  const links = featuredLinks(map.links).map((l, i) => {
    const f = city.get(l.a)!,
      t = city.get(l.b)!
    const m = (f.x + t.x) / 2
    const y = (f.y + t.y) / 2 + (f.y > 195 && t.y > 195 ? 1 : -1) * Math.abs(f.x - t.x) * 0.19
    return {
      i,
      count: l.ids.length,
      path: 'M' + f.x + ',' + f.y + ' Q' + m + ',' + y + ' ' + t.x + ',' + t.y,
    }
  })
  return { cities, links }
})
const islands = basemap.features
  .filter((f) => f.properties.kind === 'Island')
  .map((f) => geoPath(projection)(f))
function syncLink() {
  const [route, ...params] = location.hash.split('/')
  if (route !== '#activities') {
    expanded.value = null
    return
  }
  edition.value = params.includes('night') ? 'night' : 'paper'
  expanded.value = params.includes('meetings') ? 'meetings' : params.includes('compare') ? 'compare' : 'map'
}
function openEdition(value: Edition) {
  edition.value = value
  expanded.value = 'map'
  history.replaceState(history.state, '', '#activities/' + value)
}
function closeAtlas() {
  expanded.value = null
  history.replaceState(history.state, '', location.pathname + location.search)
}
defineExpose({ openEdition })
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
const maxima = computed(() =>
  columns.value.map(([key]) => Math.max(1, ...store.profiles.map((p) => p[key] ?? 0))),
)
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
      <span v-for="([key], i) in columns" :key="key" class="meter">
        <i :style="{ width: (100 * (p[key] ?? 0)) / maxima[i] + '%' }" />{{ p[key] }}
      </span>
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
  <div class="chapter-copy travel-copy">
    <div class="chapter-tag">02　/　委员活动</div>
    <h2>岛屿之间的足迹。</h2>
    <svg
      class="mini-sea"
      viewBox="0 0 550 309"
      role="img"
      aria-label="到访分布。圆面积表示按城市汇总的到访数，弧线表示同程数最多的三对城市，包含并列。"
    >
      <defs>
        <pattern id="sea-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0L5 5" stroke="currentColor" stroke-width=".5" />
        </pattern>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linejoin="round">
        <g v-for="(d, i) in islands" :key="i">
          <path v-for="width in [34, 24, 13]" :key="width" :d="d ?? ''" :stroke-width="width" opacity=".04" />
          <path :d="d ?? ''" fill="url(#sea-hatch)" opacity=".48" />
        </g>
      </g>
      <path
        v-for="l in preview.links"
        :key="l.i"
        :d="l.path"
        fill="none"
        :stroke="l.i === 0 ? 'var(--book-action)' : 'currentColor'"
        :stroke-width="1 + Math.sqrt(l.count) * 0.27"
      />
      <g v-for="c in preview.cities" :key="c.id" :transform="'translate(' + c.x + ',' + c.y + ')'">
        <title>{{ c.name }} · {{ c.visits.length }} 条到访</title>
        <circle :r="c.r + 4" fill="none" stroke="currentColor" opacity=".55" />
        <circle :r="c.r" fill="currentColor" />
        <text v-if="c.r >= 10" y="4" fill="var(--book-bg)" font-size="12" text-anchor="middle">
          {{ c.visits.length }}
        </text>
        <text
          v-if="c.r === Math.max(...preview.cities.map((p) => p.r)) && c.r > 5"
          :y="-c.r - 12"
          fill="var(--book-ink)"
          font-size="16"
          text-anchor="middle"
        >
          {{ c.name }}
        </text>
      </g>
    </svg>
    <p class="map-caption">
      <b>{{
        previewName ||
        (previewVisits.length !== visibleVisits.length
          ? '高亮记录'
          : store.state.missing
            ? '记者补证'
            : sourceName[store.state.source])
      }}</b>
      · {{ previewVisits.length }} 条到访，分布于 {{ preview.cities.length }} 座城市。
    </p>
    <div class="atlas-entries">
      <button class="book-link" aria-label="展开活动图谱" @click="openEdition('paper')">
        纸上海图 <ArrowUpRight />
      </button>
      <button class="book-link" aria-label="展开夜航图谱" @click="openEdition('night')">
        夜航日历 <ArrowUpRight />
      </button>
    </div>
  </div>
  <Teleport to="body">
    <ActivityAtlas v-if="expanded" :start="expanded" v-model:edition="edition" @close="closeAtlas" />
  </Teleport>
</template>

<style scoped>
.mini-sea {
  color: var(--book-tide);
  width: 100%;
  display: block;
  mask-image: radial-gradient(ellipse 68% 67%, #000 66%, transparent);
}
.atlas-entries {
  display: flex;
  gap: 22px;
}
.atlas-entries svg {
  width: 15px;
  height: 15px;
}
.atlas-entries button {
  margin-top: 12px;
}
.meter {
  position: relative;
  font: 500 13px var(--book-mono);
  padding-bottom: 6px;
}
.meter i {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  background: var(--book-tide);
  transition: width 0.17s;
}
.person:is(:hover, [aria-pressed='true']) i {
  background: var(--book-action);
}
.activities .person[data-mark='related'] {
  background: color-mix(in srgb, var(--book-tide) 12%, transparent);
  color: var(--book-ink);
  box-shadow: inset 3px 0 var(--book-tide);
}
.activities .person {
  min-height: 45px;
  border: 0;
}
.activities .activity-grid {
  grid-template-columns: 1.95fr repeat(4, 1fr);
  gap: 2.8%;
}
.activities .activity-info {
  font-size: 12px;
}
.activities .totals {
  border-top: 1px solid var(--book-hair);
}
@media (max-width: 1110px) {
  .activities .person-name small {
    display: none;
  }
  .activities .activity-grid {
    gap: 2%;
  }
  .meter {
    font-size: 12px;
  }
}
@media (max-width: 550px) {
  .activities .activity-grid {
    grid-template-columns: 1.74fr repeat(4, 1fr);
    padding-inline: 0;
    gap: 5px;
  }
  .activities .person-name {
    font-size: 11px;
    white-space: normal;
  }
  .meter,
  .activities .totals {
    font-size: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .meter i {
    transition: none;
  }
}
</style>
