<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ChevronRight, MapPin, Search, Route, ArrowUpRight, Clock3 } from '@lucide/vue'
import { getEvidence } from '../../shared/data'
import { shortName, sourceName, zoneName } from '../../shared/labels'
import { dateLabel, fmt, useAtlas, zoneColor } from './atlas'
import Distribution from './Distribution.vue'
const a = useAtlas()
const emit = defineEmits<{desk:[]}>()
function compareTrip() {
  if (!trip.value) return
  if (a.state.recordId !== trip.value.trip.trip_id) a.openTrip(trip.value)
  emit('desk')
}
const root = ref<HTMLElement>()
const term = ref('')
const placeId = computed(() => (a.pane.kind === 'place' ? a.pane.id : null))
const place = computed(() => (placeId.value ? getEvidence('place', placeId.value) : undefined))
const hits = computed(() => a.travel.visits.filter((v) => v.place_id === placeId.value))
const personCounts = computed(() =>
  a.people
    .map((p) => ({ name: p.name, n: hits.value.filter((v) => v.person_id === p.name).length }))
    .filter((p) => p.n),
)
const trip = computed(() => (a.pane.kind === 'trip' ? a.travel.byId.get(a.pane.id) : undefined))
const places = computed(() => {
  const p = a.pane
  if (p.kind !== 'places') return []
  return a.geo.places
    .filter((g) => {
      const t = getEvidence('place', g.id)!
      return (
        (!p.city || t.nearest_city === p.city) &&
        (!p.zone || t.zone === p.zone) &&
        match([g.name, g.id, t.nearest_city, zoneName[t.zone ?? '']])
      )
    })
    .sort((x, y) => y.visits.length - x.visits.length)
})
const rows = computed(() => {
  if (!place.value && a.pane.kind !== 'list') return []
  const ids = a.pane.kind === 'list' ? a.pane.ids : [...new Set(hits.value.map((v) => v.trip_id))]
  return ids.flatMap((id) => {
    const j = a.travel.byId.get(id)
    return j && match([id, j.trip.person_id, j.trip.date]) ? [j] : []
  })
})
const title = computed(() => {
  const p = a.pane
  if (p.kind === 'places') return p.city || zoneName[p.zone ?? ''] || '到访地点'
  if (p.kind === 'list') return p.title
  if (p.kind === 'trip') return p.id
  return '地点详情'
})
function match(values: (string | null)[]) {
  return values.join(' ').toLowerCase().includes(term.value.trim().toLowerCase())
}
watch(
  () => a.pane,
  () => {
    term.value = ''
    root.value?.scrollTo({ top: 0 })
    if (a.pane.kind !== 'overview' && window.innerWidth <= 790)
      root.value?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
</script>

<template>
  <aside class="inspector oa-scroll" ref="root" aria-label="出行调查明细">
    <Distribution v-if="a.pane.kind === 'overview'" />
    <div class="detail" v-else>
      <header class="oa-line">
        <button class="oa-icon" aria-label="返回上一级" @click="a.back()"><ArrowLeft /></button>
        <h3 :title="title">{{ title }}</h3>
        <button class="oa-link" @click="a.toOverview()">概览</button>
      </header>
      <template v-if="trip">
        <div class="trip-title oa-line">
          <button class="oa-link" @click="a.selectPerson(trip.trip.person_id)">
            {{ trip.trip.person_id }}<ArrowUpRight />
          </button>
          <b>{{ trip.trip.date }}</b>
        </div>
        <p class="oa-hint">
          开始 {{ trip.trip.start_raw.slice(0, 5) }} · 结束钟点 {{ trip.trip.end_raw.slice(0, 5) }}
          <span v-if="trip.overnight">（次日）</span>
        </p>
        <div v-if="trip.duration !== null" class="trip-time">
          <div>
            <Clock3 />推断 <b>{{ fmt(trip.duration) }}</b> 分钟 · 观测 <b>{{ fmt(trip.observed!) }}</b> 分钟
          </div>
          <small>区间包含路程与记录空白，不能视为工时。</small>
          <p v-if="trip.overlapIds.length">
            重叠行程
            <button
              class="oa-link"
              v-for="id in trip.overlapIds"
              :key="id"
              @click="a.openTrip(a.travel.byId.get(id)!)"
            >
              {{ id }}
            </button>
          </p>
        </div>
        <div class="oa-line detail-label">
          <h3>{{ trip.visits.length }} 条到访</h3>
          <span v-if="a.compare" class="oa-key"
            >{{ sourceName[a.reference] }}
            {{ a.compare.before.byId.get(trip.trip.trip_id)?.visits.length ?? 0 }} → 记者版
            {{ trip.visits.length }}</span
          >
          <button v-else class="oa-link" @click="a.store.select([{ kind: 'trip', id: trip.trip.trip_id }])">
            高亮行程
          </button>
        </div>
        <div v-for="g in trip.groups" class="instant" :key="g.time" :data-instant="g.time">
          <div class="moment">
            {{ dateLabel(g.time) }}　{{ g.time.slice(11, 16) }}
            <em v-if="g.visits.length > 1">同刻 · {{ g.visits.length }} 处</em>
          </div>
          <button
            v-for="v in g.visits"
            :key="v.visit_id"
            :title="v.visit_id"
            @click="a.selectPlace(v.place_id)"
            :class="{ active: a.marked('visit', v.visit_id) || a.hovered('visit', v.visit_id) }"
            @pointerenter="a.hover('visit', v.visit_id)"
            @pointerleave="a.clearHover()"
          >
            <span>{{ getEvidence('place', v.place_id)?.name || v.place_id }}</span
            ><strong v-if="a.extraIds.has(v.visit_id)">新增</strong><ChevronRight />
          </button>
        </div>
        <div class="oa-empty" v-if="!trip.visits.length">行程可见，当前材料没有到访记录。</div>
        <button class="oa-link compare-trip" @click="compareTrip" data-return-trip>在工作台对照本趟三份来源 <ArrowUpRight/></button>
        <details class="trace">
          <summary>记录 ID 与原始时间</summary>
          <p>{{ trip.trip.date_raw }} · {{ trip.trip.start_raw }} — {{ trip.trip.end_raw }}</p>
          <code v-for="v in trip.visits" :key="v.visit_id">{{ v.visit_id }}<br />{{ v.time_raw }}</code>
        </details>
      </template>
      <template v-else-if="a.pane.kind === 'places'">
        <p class="oa-hint">{{ places.length }} 个地点 · 点选查看行程与委员</p>
        <label class="lookup"
          ><Search /><input
            v-model="term"
            type="search"
            placeholder="地点、城市、区域或 ID"
            aria-label="查找地点"
        /></label>
        <button
          class="line-item"
          v-for="p in places"
          :key="p.id"
          :data-location="p.id"
          @click="a.selectPlace(p.id)"
          @pointerenter="a.hover('place', p.id)"
          @pointerleave="a.clearHover()"
        >
          <MapPin :style="{ color: zoneColor(p.visits[0].zone) }" />
          <span
            >{{ p.name
            }}<small
              >{{ getEvidence('place', p.id)?.nearest_city }} · {{ zoneName[p.visits[0].zone ?? ''] }}</small
            ></span
          >
          <b>{{ p.visits.length }}</b
          ><ChevronRight />
        </button>
        <p v-if="!places.length" class="oa-empty">没有匹配的地点</p>
      </template>
      <template v-else>
        <div v-if="place">
          <h2>{{ place.name }}</h2>
          <p class="oa-hint">
            {{ zoneName[place.zone ?? ''] }} · {{ place.nearest_city }} 附近{{
              place.name_source === 'generated' ? ' · 生成名称' : ''
            }}
          </p>
          <div class="place-hits oa-line">
            <b data-testid="place-hits">{{ hits.length }} 条到访 · {{ personCounts.length }} 人</b>
            <button class="oa-link" @click="a.store.select([{ kind: 'place', id: place.place_id }])">
              高亮地点
            </button>
          </div>
          <div class="person-bars">
            <button
              v-for="c in personCounts"
              :key="c.name"
              :title="c.name + ' · ' + c.n + ' 条到访'"
              @click="
                a.list(shortName(c.name) + ' 到访此处', [
                  ...new Set(hits.filter((v) => v.person_id === c.name).map((v) => v.trip_id)),
                ])
              "
              @pointerenter="a.hover('member', c.name)"
              @pointerleave="a.clearHover()"
            >
              {{ shortName(c.name)
              }}<i :style="{ width: (c.n * 100) / Math.max(...personCounts.map((p) => p.n)) + '%' }" /><b>{{
                c.n
              }}</b>
            </button>
          </div>
        </div>
        <div class="oa-line detail-label">
          <h3>{{ rows.length }} 次行程</h3>
          <small>{{ a.compare ? '基准 → 记者版' : '点击回查到访' }}</small>
        </div>
        <label class="lookup"
          ><Search /><input
            v-model="term"
            type="search"
            placeholder="委员、日期或行程 ID"
            aria-label="查找行程"
        /></label>
        <button
          v-for="j in rows"
          :key="j.trip.trip_id"
          :data-trip="j.trip.trip_id"
          class="line-item"
          @click="a.openTrip(j)"
          @pointerenter="a.hover('trip', j.trip.trip_id)"
          @pointerleave="a.clearHover()"
          :class="{ active: a.hovered('trip', j.trip.trip_id) }"
        >
          <Route />
          <span
            >{{ shortName(j.trip.person_id) }} · {{ dateLabel(j.trip.date)
            }}<small
              >{{ j.trip.trip_id }}{{ j.overnight ? ' · 跨日' : '' }}{{ j.overlapIds.length ? ' · 重叠' : ''
              }}{{ j.groups.some((g) => g.visits.length > 1) ? ' · 同刻' : '' }}</small
            ></span
          >
          <b
            ><template v-if="a.compare"
              >{{ a.compare.before.byId.get(j.trip.trip_id)?.visits.length ?? 0 }} → </template
            >{{ j.visits.length }} 条</b
          ><ChevronRight />
        </button>
        <p v-if="!rows.length" class="oa-empty">没有匹配的行程</p>
      </template>
    </div>
  </aside>
</template>
<style scoped>
.inspector {
  border-left: 1px solid var(--oa-line);
  background: var(--oa-panel);
}
.detail {
  padding: 0 18px 16px;
}
.detail > header {
  padding: 11px 0 10px;
  margin: 0 0 13px;
  border-bottom: 1px solid var(--oa-line);
  position: sticky;
  top: 0;
  background: var(--oa-panel);
  z-index: 1;
}
.detail > header h3 {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  flex: 1;
}
.detail > header .oa-icon {
  margin-left: -6px;
}
.detail h2 {
  overflow-wrap: anywhere;
  line-height: 1.25;
  font-size: 19px;
  margin-bottom: 5px;
}
.detail-label,
.place-hits {
  margin: 14px 0 7px;
  font-size: 13px;
}
.lookup {
  position: relative;
  display: block;
  margin: 9px 0;
}
.lookup svg {
  position: absolute;
  width: 15px;
  top: 9px;
  left: 8px;
  color: var(--oa-muted);
}
.lookup input {
  width: 100%;
  padding: 6px 5px 6px 30px;
  border: 1px solid var(--oa-line);
  border-radius: 6px;
  background: var(--oa-soft);
  font-size: 13px;
  outline-offset: 1px;
}
.person-bars button {
  display: grid;
  width: 100%;
  grid-template-columns: 53px 1fr 20px;
  gap: 9px;
  font-size: 12px;
  min-height: 24px;
}
.person-bars button i {
  display: block;
  height: 7px;
  background: var(--oa-old);
  border-radius: 0 2px 2px 0;
}
.person-bars button b {
  text-align: right;
}
.line-item {
  width: 100%;
  padding: 9px 0;
  display: flex;
  justify-content: flex-start;
  font-size: 13px;
  border-bottom: 1px solid var(--oa-grid);
}
.line-item span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.35;
}
.line-item b {
  font-size: 12px;
  white-space: nowrap;
}
.line-item small {
  display: block;
  margin-top: 3px;
  font-size: 11px;
}
.line-item svg,
.instant svg {
  width: 15px;
  height: 15px;
  color: var(--oa-faint);
  flex: none;
}
.line-item:hover,
.line-item.active,
.instant button:hover,
.person-bars button:hover {
  background: var(--oa-hover);
}
.trip-title {
  margin-bottom: 2px;
}
.trip-title button,
.trip-title b {
  font-size: 14px;
}
.trip-time {
  font-size: 12px;
  padding: 9px 11px;
  margin-top: 10px;
  border-radius: 6px;
  background: var(--oa-soft);
  line-height: 1.7;
}
.trip-time svg {
  width: 14px;
  height: 14px;
  vertical-align: middle;
  margin-right: 5px;
}
.trip-time small {
  font-size: 11px;
}
.trip-time button {
  margin-right: 8px;
}
.compare-trip { margin:12px 0; }
.instant {
  position: relative;
  padding: 4px 0 7px 15px;
  border-left: 1px solid var(--oa-line);
  margin-left: 4px;
}
.instant::before {
  content: '';
  position: absolute;
  top: 8px;
  left: -4px;
  background: var(--oa-panel);
  border-radius: 50%;
  width: 5px;
  height: 5px;
  border: 1.5px solid var(--oa-old);
}
.moment {
  font-size: 12px;
  color: var(--oa-muted);
}
.moment em {
  font-style: normal;
  font-size: 11px;
  padding: 2px 6px;
  color: var(--oa-accent);
  background: var(--oa-accent-soft);
  border-radius: 3px;
  margin-left: 3px;
}
.instant button {
  width: 100%;
  text-align: left;
  font-size: 12px;
  line-height: 1.4;
  padding: 4px;
  border-radius: 4px;
}
.instant button span {
  flex: 1;
  overflow-wrap: anywhere;
}
.instant strong {
  font-size: 11px;
  color: var(--oa-added);
  white-space: nowrap;
}
.instant button.active {
  box-shadow: inset 2px 0 var(--oa-blue);
  background: var(--oa-blue-soft);
}
.trace {
  font-size: 12px;
  border-top: 1px solid var(--oa-line);
  margin-top: 10px;
  padding-top: 10px;
}
.trace summary {
  font-size: 12px;
}
.trace code {
  font-size: 11px;
}
@media (max-width: 760px) {
  .inspector {
    max-height: 440px;
    border-left: 0;
    border-top: 1px solid var(--oa-line);
  }
}
</style>
