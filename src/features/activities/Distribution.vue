<script setup lang="ts">
import { computed, ref } from 'vue'
import { arc, pie, type PieArcDatum } from 'd3'
import { ArrowRight, ChevronRight, MapPin, Search, Route } from '@lucide/vue'
import { sourceName } from '../../shared/labels'
import { fmt, useAtlas, zoneColor, zones } from './atlas'
import { featuredLinks } from './model'

const a = useAtlas()
const total = computed(() => a.travel.visits.length)
const hovered = ref<string>()
const expanded = ref(false)
const byPlace = ref(false)
const parts = computed(() =>
  zones
    .map((z) => {
      const vs = a.travel.visits.filter((v) => v.zone === z.key)
      const added = vs.filter((v) => a.extraIds.has(v.visit_id)).length
      return { ...z, count: vs.length, added, base: vs.length - added }
    })
    .sort((x, y) => y.count - x.count),
)
const active = computed(() => parts.value.find((p) => p.key === hovered.value) ?? parts.value[0])
const arcs = computed(() =>
  pie<(typeof parts.value)[number]>()
    .value((d) => d.count)
    .sort(null)(parts.value.filter((p) => p.count)),
)
const ring = arc<unknown, PieArcDatum<(typeof parts.value)[number]>>()
  .innerRadius(43)
  .outerRadius(57)
  .padAngle(0.016)
  .cornerRadius(2.5)
const leaders = computed(() => [...a.geo.places].sort((a, b) => b.visits.length - a.visits.length))
const extra = computed(() => a.compare?.extra.length ?? 0)
const topPairs = computed(() => featuredLinks(a.geo.links))
const recoveredPlaces = computed(() =>
  a.geo.places
    .map((p) => ({
      id: p.id,
      name: p.name,
      count: p.visits.filter((v) => a.extraIds.has(v.visit_id)).length,
    }))
    .filter((p) => p.count)
    .sort((x, y) => y.count - x.count)
    .slice(0, 3),
)
const dominant = computed(() => [...parts.value].sort((x, y) => y.added - x.added)[0])
const rate = (n: number, m: number) => (m ? ((n * 100) / m).toFixed(1) + '%' : '—')
</script>
<template>
  <div v-if="a.compare" class="distribution compare-panel" :class="{ 'show-recovery': byPlace }">
    <div class="dateline">02.3　/　{{ a.reference === 'union' ? '双方并集' : a.reference }}　×　记者版</div>
    <div class="oa-line">
      <h2>漏掉的足迹<em>。</em></h2>
      <button
        class="oa-link"
        @click="
          a.list(
            '同批行程',
            a.travel.journeys.map((j) => j.trip.trip_id),
          )
        "
      >
        {{ a.travel.journeys.length }} 次行程<ChevronRight />
      </button>
    </div>
    <div class="metrics">
      <div>
        <b data-testid="before-visits">{{ fmt(a.compare.before.visits.length) }}</b
        ><span>{{ sourceName[a.reference] }}</span>
      </div>
      <ArrowRight :size="20" color="#8da1a5" />
      <div>
        <b data-testid="after-visits">{{ fmt(total) }}</b
        ><span>记者版</span>
      </div>
      <div class="extra-stat">
        <b data-testid="extra-visits">+{{ fmt(extra) }}</b
        ><span>新增到访</span>
      </div>
    </div>
    <p class="delta-summary" v-if="extra">
      补回的到访中，<b>{{ rate(dominant.added, extra) }}</b> 位于{{ dominant.name }}。
    </p>
    <p v-else class="delta-summary">这批行程下，记者版没有新增到访。</p>
    <button v-if="recoveredPlaces.length" class="oa-link" @click="byPlace = !byPlace">
      {{ byPlace ? '按区域比较' : '按新增地点查看' }}<ChevronRight />
    </button>
    <div class="delta-list">
      <button
        v-for="p in parts"
        :key="p.key"
        :disabled="!p.count"
        :data-testid="'zone-' + p.key"
        @click="a.selectGroup({ zone: p.key })"
        :title="p.name + ' · 原有 ' + p.base + ' 条，新增 ' + p.added + ' 条'"
      >
        <span>{{ p.name }}</span>
        <div class="track">
          <i :style="{ width: (100 * p.base) / (parts[0].count || 1) + '%' }" /><i
            :style="{ width: (100 * p.added) / (parts[0].count || 1) + '%' }"
          />
        </div>
        <b>{{ p.base }}</b
        ><strong>+{{ p.added }}</strong>
      </button>
    </div>
    <button
      class="recover"
      aria-label="查看原先无到访的行程"
      :disabled="!a.compare.recovered.length"
      @click="
        a.list(
          '原先无到访的行程',
          a.compare.recovered.map((j) => j.trip.trip_id),
          true,
        )
      "
    >
      <Route /> {{ a.compare.recovered.length }} 次行程{{
        a.scope.places ? '补回此处到访' : '从无地点到有记录'
      }}
      <ChevronRight />
    </button>
    <div v-if="recoveredPlaces.length" class="night-extra" data-testid="recovery-list">
      <div class="oa-line">
        <h3>新增到访最多的地点</h3>
        <small>新增条数</small>
      </div>
      <button
        v-for="p of recoveredPlaces"
        :key="p.id"
        @click="a.selectPlace(p.id)"
        @pointerenter="a.hover('place', p.id)"
        @pointerleave="a.clearHover()"
      >
        <span>{{ p.name }}</span
        ><b>+{{ p.count }}</b
        ><ChevronRight />
      </button>
    </div>
  </div>
  <div v-else class="distribution">
    <div class="dateline">02.1　/　OCEANUS　·　2040</div>
    <div class="oa-line">
      <h2>群岛足迹<em>。</em></h2>
    </div>
    <div class="metrics">
      <button
        title="按行程查看到访"
        @click="
          a.list(
            '全部行程',
            a.travel.journeys.map((j) => j.trip.trip_id),
          )
        "
      >
        <b data-testid="visit-total">{{ fmt(total) }}</b
        ><span>到访记录</span>
      </button>
      <button
        title="查看行程"
        @click="
          a.list(
            '全部行程',
            a.travel.journeys.map((j) => j.trip.trip_id),
          )
        "
      >
        <b data-testid="trip-total">{{ fmt(a.travel.journeys.length) }}</b
        ><span>行程</span>
      </button>
      <button title="查看地点" @click="a.navigate({ kind: 'places' })">
        <b>{{ a.summary.distinctPlaces }}</b
        ><span>地点</span>
      </button>
    </div>
    <div class="oa-line browse-place">
      <button class="oa-link" @click="a.navigate({ kind: 'places' })"><Search /> 查找地点</button>
      <button class="oa-link" :aria-pressed="expanded" @click="expanded = !expanded">
        {{ expanded ? '回到概览' : '查看区域构成' }}<ChevronRight />
      </button>
    </div>
    <div class="zone-chart" v-if="total" v-show="expanded">
      <div class="ring">
        <svg viewBox="-60 -60 120 120" aria-label="各类区域的到访占比" @mouseleave="hovered = undefined">
          <path
            v-for="slice in arcs"
            :key="slice.data.key"
            :fill="slice.data.color"
            :d="ring(slice) ?? ''"
            :opacity="hovered && hovered !== slice.data.key ? 0.45 : 1"
            @mouseenter="hovered = slice.data.key"
            @click="a.selectGroup({ zone: slice.data.key })"
          />
        </svg>
        <div>
          <b>{{ rate(active.count, total) }}</b
          ><span>{{ active.name }}</span>
        </div>
      </div>
      <div class="zone-list" @mouseleave="hovered = undefined">
        <button
          v-for="part in parts"
          :key="part.key"
          :disabled="!part.count"
          :class="{ hot: part.key === hovered }"
          @focus="hovered = part.key"
          @blur="hovered = undefined"
          @mouseenter="hovered = part.key"
          @click="a.selectGroup({ zone: part.key })"
        >
          <i :style="{ background: part.color }" />{{ part.name }}
          <span class="zone-bar"
            ><span :style="{ width: (part.count / total) * 100 + '%', background: part.color }"
          /></span>
          <b>{{ fmt(part.count) }}</b
          ><small class="zone-rate">{{ rate(part.count, total) }}</small>
        </button>
      </div>
    </div>
    <p class="oa-empty" v-else>当前范围内没有可见地点。可改选来源或放宽筛选。</p>
    <div v-if="leaders.length && !expanded" class="leaders">
      <div class="oa-line">
        <h3>高频地点</h3>
        <button class="oa-link" @click="a.navigate({ kind: 'places' })">查看全部<ChevronRight /></button>
      </div>
      <button
        v-for="p in leaders.slice(0, 3)"
        :key="p.id"
        :class="{ active: p.visits.some(a.lit) || a.hovered('place', p.id) }"
        @pointerenter="a.hover('place', p.id)"
        @pointerleave="a.clearHover()"
        @click="a.selectPlace(p.id)"
      >
        <MapPin :style="{ color: zoneColor(p.visits[0]?.zone) }" /><span :title="p.name">{{ p.name }}</span
        ><b>{{ p.visits.length }}</b
        ><ChevronRight />
      </button>
    </div>
    <div v-if="topPairs.length && !expanded" class="night-extra" data-testid="pair-list">
      <div class="oa-line">
        <h3>常见同程</h3>
        <small>共同行程数</small>
      </div>
      <button
        v-for="pair of topPairs"
        :key="pair.a + pair.b"
        class="pair-row"
        @click="a.list(pair.a + ' · ' + pair.b, pair.ids, true)"
        @focus="a.previewPair = pair"
        @blur="a.clearHover()"
        @pointerenter="a.previewPair = pair"
        @pointerleave="a.clearHover()"
      >
        <span>{{ pair.a }} · {{ pair.b }}</span
        ><b>{{ pair.ids.length }}</b>
        <i :style="{ width: (pair.ids.length / topPairs[0].ids.length) * 100 + '%' }" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.night-extra {
  display: none;
  border-top: var(--oa-rule);
  padding-top: 14px;
}
.night-extra .oa-line {
  margin-bottom: 7px;
}
.night-extra button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 5px;
  padding: 8px 2px;
  font-size: 12px;
  text-align: left;
  position: relative;
}
.night-extra button:hover {
  background: var(--oa-hover);
}
.night-extra button span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.night-extra button b {
  margin-left: auto;
  color: var(--oa-accent);
  font-family: var(--oa-mono);
}
.night-extra button i {
  position: absolute;
  bottom: 0;
  height: 2px;
  background: var(--oa-pine);
  border-radius: 2px;
  left: 0;
}
.night-extra .pair-row:first-of-type i {
  background: var(--oa-accent);
}
.night-extra .pair-row:not(:first-of-type) b {
  color: var(--oa-pine);
}
@media (min-width: 1080px) {
  :global(.oa[data-skin='night'] .night-extra) {
    display: block;
  }
  :global(.oa[data-skin='night'] .distribution .leaders > button) {
    min-height: 31px;
  }
}
.zone-bar,
.zone-rate {
  display: none;
}
:global(.oa[data-skin='paper'] .distribution .zone-rate) {
  width: 42px;
  display: block;
  text-align: right;
  font-size: 11px;
}
:global(.oa[data-skin='paper'] .distribution .zone-chart) {
  display: block;
  padding-block: 9px;
}
:global(.oa[data-skin='paper'] .distribution .ring) {
  display: none;
}
:global(.oa[data-skin='paper'] .distribution .zone-bar) {
  display: block;
  height: 6px;
  flex: 1;
  margin: 0 5px;
  background: var(--oa-track);
}
.zone-bar span {
  display: block;
  height: 100%;
}
:global(.oa[data-skin='paper'] .distribution .zone-list b) {
  width: 30px;
  text-align: right;
}
:global(.oa[data-skin='paper'] .distribution .zone-list button) {
  min-height: clamp(20px, 2.75vh, 30px);
}
:global(.oa[data-skin='paper'] .distribution .zone-list button i) {
  width: 0;
  display: none;
}
:global(.oa[data-skin='paper'] .distribution .metrics b) {
  font: normal clamp(25px, 2.62vw, 41px) / 1.24 var(--oa-nums);
  letter-spacing: -0.03em;
}
:global(.oa[data-skin='paper'] .distribution .metrics > button:first-child b) {
  color: var(--oa-accent);
}
:global(.oa[data-skin='night'] .distribution .metrics b) {
  font-family: var(--oa-nums);
  letter-spacing: -0.055em;
}
:global(.oa[data-skin='night'] .distribution .ring svg) {
  filter: drop-shadow(0px 0px 7px #52c4d626);
}
:global(.oa[data-skin='night'] .distribution .ring::after) {
  content: '';
  position: absolute;
  inset: 18%;
  border-radius: 50%;
  pointer-events: none;
  background: repeating-conic-gradient(#abdae67a 0deg 1deg, transparent 1deg 5deg);
  mask-image: radial-gradient(circle closest-side, transparent 92%, black 93% 99%, transparent 100%);
}
:global(.oa[data-skin='night'] .distribution .ring b) {
  letter-spacing: -0.02em;
  font: 550 clamp(16px, 1.42vw, 22px) var(--oa-mono);
}
.distribution {
  padding: clamp(14px, 1.4vw, 23px);
  display: flex;
  min-height: 100%;
  flex-direction: column;
  gap: clamp(9px, 1.3vh, 18px);
  justify-content: space-between;
}
.metrics {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}
.metrics > button,
.metrics > div {
  flex: 1;
  display: flex;
  flex-flow: column;
  align-items: flex-start;
  gap: 1px;
}
.metrics > button:last-child,
.metrics > div:last-child {
  flex: 0 1 22%;
}
.metrics b {
  font-weight: 670;
  font-size: clamp(23px, 2.05vw, 33px);
  letter-spacing: -0.04em;
  line-height: 1.23;
}
.metrics span,
.ring span {
  font-size: 12px;
  color: var(--oa-muted);
  white-space: nowrap;
}
.metrics > button:hover b {
  color: var(--oa-pine);
  text-decoration: underline;
  text-decoration-thickness: 1.5px;
}
.zone-chart {
  display: grid;
  grid-template-columns: 1fr 1.12fr;
  align-items: center;
  gap: 6%;
  padding-block: clamp(8px, 1.15vh, 14px);
  border-block: 1px solid var(--oa-line);
}
.ring {
  position: relative;
  width: 100%;
  max-width: 170px;
  justify-self: center;
}
.ring svg {
  display: block;
  width: 100%;
}
.ring svg path {
  cursor: pointer;
  transition: opacity 0.16s;
}
.ring div {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.ring b {
  font-size: clamp(18px, 1.63vw, 25px);
  font-weight: 690;
  line-height: 1.4;
  letter-spacing: -0.05em;
}
.ring span {
  font-size: 11px;
}
.zone-list button,
.leaders > button {
  display: flex;
  justify-content: flex-start;
  width: 100%;
  gap: 7px;
  min-height: clamp(20px, 2.6vh, 29px);
  font-size: 12px;
  border-radius: 4px;
  line-height: 1.25;
  padding: 2px 4px;
}
.zone-list button.hot,
.leaders > button:hover,
.leaders > button.active,
.delta-list button:hover {
  background: var(--oa-hover);
}
.zone-list button i {
  height: 9px;
  width: 9px;
  border-radius: 3px;
}
.zone-list button b,
.leaders > button b {
  margin-left: auto;
}
.leaders > .oa-line {
  margin-bottom: 5px;
}
.leaders > button {
  min-height: clamp(25px, 3.3vh, 38px);
  padding: 1px 0;
}
.leaders > button span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12px;
}
.leaders > button svg {
  width: 14px;
  height: 14px;
  color: var(--oa-faint);
}
.extra-stat b,
.delta-summary b,
.delta-list strong {
  color: var(--oa-added);
}
.delta-summary {
  font-size: 13px;
  color: var(--oa-ink);
  line-height: 1.5;
  background: var(--oa-accent-soft);
  border-radius: 7px;
  padding: 9px 11px;
}
.delta-list button {
  display: grid;
  grid-template-columns: 53px 1fr 27px 38px;
  gap: 5px;
  width: 100%;
  min-height: clamp(23px, 3.1vh, 36px);
  font-size: 12px;
  border-radius: 4px;
}
.delta-list button b,
.delta-list button strong {
  text-align: right;
}
.track {
  display: flex;
  height: 9px;
  border-radius: 2px;
  overflow: hidden;
  background: var(--oa-soft);
}
.track i {
  display: block;
  height: 100%;
  background: var(--oa-old);
}
.track i + i {
  background: var(--oa-extra);
}
.recover {
  font-weight: 600;
  font-size: 13px;
  padding: 9px 8px;
  color: var(--oa-pine);
  border-radius: 7px;
  background: var(--oa-hover);
}
.recover svg:last-child {
  margin-left: auto;
}
.recover:enabled:hover {
  color: var(--oa-panel);
  background: var(--oa-pine);
}
@media (max-height: 840px), (min-width: 1300px) and (max-height: 905px) {
  .distribution {
    padding: 14px 18px;
    gap: 7px;
  }
  .ring {
    max-width: 129px;
  }
  .zone-chart {
    padding-block: 7px;
  }
  .zone-list button {
    min-height: 20px;
  }
  .leaders > button {
    min-height: 24px;
  }
  .metrics b {
    font-size: 24px;
  }
}
@media (max-width: 760px) {
  .distribution {
    padding: 14px 18px;
    gap: 12px;
  }
  .zone-chart {
    grid-template-columns: 1fr 1fr;
  }
  .ring {
    max-width: 132px;
  }
  .leaders > button {
    min-height: 31px;
  }
}
</style>
