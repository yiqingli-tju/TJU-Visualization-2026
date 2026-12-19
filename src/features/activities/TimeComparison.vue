<script setup lang="ts">
import { computed } from 'vue'
import { shortName } from '../../shared/labels'
import { fmt, useAtlas } from './atlas'

const a = useAtlas()
const time = computed(() => a.travel.hasTime)
const axes = computed(() => ['参与', '行程', time.value ? '推断分钟' : '到访'])
const sorted = computed(() => {
  const rows = a.people.map((p) => ({
    name: p.name,
    values: [p.stances, p.trips, time.value ? p.coveredMinutes! : p.visits],
    total: time.value ? p.coveredMinutes! : p.trips,
    seen: time.value ? p.observedMinutes! : p.tripsWithVisits,
  }))
  const orders = [0, 1, 2].map((i) =>
    [...rows].sort((x, y) => y.values[i] - x.values[i] || x.name.localeCompare(y.name)),
  )
  return orders[0].map((p) => ({ ...p, ranks: orders.map((order) => order.indexOf(p)) }))
})
const scale = computed(() => Math.max(1, ...sorted.value.map((r) => r.total)))
const orderedMeetings = computed(() => sorted.value.map((p) => a.board.rows.find((r) => r.name === p.name)!))
const hovered = computed(() => a.people.find((p) => a.hovered('member', p.name))?.name)
// 并列第一时不默认突出其中一个人。同分仅按姓名排版。
const lead = computed(() => {
  const [p, q] = sorted.value
  return p && q && p.values[0] > q.values[0] ? p : null
})
const active = computed(() => sorted.value.find((p) => p.name === (hovered.value ?? a.focus)) ?? lead.value)
const rowY = (rank: number) => ((rank + 0.5) * 100) / sorted.value.length + '%'
const path = (ranks: number[]) => {
  const [y0, y1, y2] = ranks.map((i) => ((i + 0.5) * 100) / sorted.value.length)
  return 'M0 ' + y0 + ' C24 ' + y0 + ' 26 ' + y1 + ' 50 ' + y1 + ' S76 ' + y2 + ' 100 ' + y2
}
</script>
<template>
  <div class="comparison">
    <header class="rank-intro">
      <div>
        <span>02.2　/　会议与出行</span>
        <h2>参会多，出行也多吗<em>？</em></h2>
      </div>
      <p v-if="active" data-testid="active-caption">
        <b>{{ active.name }}</b> 有 <b>{{ active.values[0] }}</b> 条会议参与记录，留下
        <b>{{ active.values[1] }}</b> 次行程。<br />
        <template v-if="time"
          >按人合并重叠区间后，推断覆盖 <b>{{ fmt(active.total) }}</b> 分钟，首末观测覆盖
          <b>{{ fmt(active.seen) }}</b> 分钟。</template
        >
        <template v-else
          >其中 <b>{{ active.seen }}</b> 次行程有可见地点，共 <b>{{ active.values[2] }}</b> 条到访。</template
        >
      </p>
      <p v-else>各列按数值从高到低排列，同值按姓名排。<br />点一位委员，沿着同一条线比较活动。</p>
    </header>
    <slot name="tools" />
    <div class="comparison-plot">
      <slot :rows="orderedMeetings" :hot="active?.name" />
      <div class="ranking">
        <div class="ranked">
          <div class="axis">
            <span v-for="label in axes" :key="label">{{ label }}</span>
          </div>
          <div class="routes" :style="{ height: 'calc(var(--seat) * ' + sorted.length + ')' }">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <g
                v-for="p in sorted"
                :key="p.name"
                @pointerenter="a.hover('member', p.name)"
                @pointerleave="a.clearHover()"
                @click="a.selectPerson(p.name)"
              >
                <path :d="path(p.ranks)" stroke="transparent" stroke-width="12" />
                <path
                  :d="path(p.ranks)"
                  :stroke="active === p ? 'var(--oa-accent)' : 'var(--oa-pine)'"
                  :stroke-width="active === p ? 4 : 1.5"
                  :opacity="active === p ? 1 : 0.36"
                />
              </g>
            </svg>
            <div v-for="p in sorted" :key="p.name" class="route" :class="{ hot: active === p }">
              <button
                class="rank-name"
                :style="{ top: rowY(p.ranks[0]) }"
                @click="a.selectPerson(p.name)"
                @pointerenter="a.hover('member', p.name)"
                @pointerleave="a.clearHover()"
              >
                {{ shortName(p.name) }}
              </button>
              <button
                v-for="(rank, i) in p.ranks"
                :key="i"
                :data-rank-start="!i ? p.name : undefined"
                :style="{ top: rowY(rank), left: i * 50 + '%' }"
                :title="p.name + ' · ' + axes[i] + ' ' + p.values[i]"
                :aria-label="p.name + ' · ' + axes[i] + ' ' + p.values[i]"
                @click="a.selectPerson(p.name)"
                @pointerenter="a.hover('member', p.name)"
                @pointerleave="a.clearHover()"
              >
                {{ fmt(p.values[i]) }}
              </button>
            </div>
          </div>
        </div>
        <div class="durations">
          <div class="duration-key">
            <span>{{ time ? '推断 / 观测（分钟）' : '行程 / 有到访（次）' }}</span>
            <span>{{ time ? '观测' : '有到访' }}</span>
          </div>
          <button
            v-for="p in sorted"
            :key="p.name"
            class="bar-row"
            :class="{ hot: active === p, related: a.marked('member', p.name) }"
            :style="{ top: 'calc(var(--seat) * ' + p.ranks[2] + ' + var(--axis))' }"
            :data-duration="p.name"
            :title="p.name + ' · ' + fmt(p.total) + ' / ' + fmt(p.seen)"
            @click="a.selectPerson(p.name)"
            @pointerenter="a.hover('member', p.name)"
            @pointerleave="a.clearHover()"
          >
            <span class="only-reader"
              >{{ p.name }} · {{ time ? '推断' : '行程' }} {{ fmt(p.total) }} · {{ time ? '观测' : '有到访' }}
            </span>
            <b v-if="!time">{{ p.total }}</b>
            <span class="range"
              ><i :style="{ width: (100 * p.total) / scale + '%' }" /><i
                :style="{ width: (100 * p.seen) / scale + '%' }"
            /></span>
            <b>{{ fmt(p.seen) }}</b>
          </button>
        </div>
      </div>
    </div>
    <div class="explain oa-hint">
      <slot name="readout" />
      <p>
        各列从高到低，同值按姓名排。{{
          time
            ? '浅条为推断区间，深条为首末到访跨度。两者均含记录空白，不代表公务工时。'
            : '浅条为行程，深条为有到访的行程。需选记者版并清除地点筛选才可比较时长。'
        }}
      </p>
    </div>
  </div>
</template>
<style scoped>
.comparison {
  --seat: clamp(45px, 5.9vh, 69px);
  --axis: 34px;
}
.rank-intro,
.comparison-plot,
.ranking,
.axis,
.duration-key,
.explain {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.rank-intro {
  gap: 24px;
  margin: clamp(13px, 3.6vh, 60px) 0 clamp(22px, 4vh, 48px);
  align-items: end;
}
.rank-intro span {
  color: var(--oa-accent);
  font: 550 12px/1.8 var(--oa-mono);
  letter-spacing: 0.09em;
}
.comparison .rank-intro h2 {
  font: 600 clamp(28px, 3.5vw, 59px) / 1.3 var(--oa-display);
  letter-spacing: -0.05em;
  margin: 12px 0 0;
}
.rank-intro em {
  color: var(--oa-accent);
  font-style: normal;
}
.rank-intro p {
  color: var(--oa-muted);
  font-size: clamp(13px, 1vw, 17px);
  line-height: 1.9;
  min-height: 3.8em;
  max-width: 50%;
}
.rank-intro b {
  color: var(--oa-accent);
  font-weight: 610;
}
.comparison-plot {
  align-items: start;
  gap: 25px;
  margin: 15px 0;
}
.ranking {
  align-items: start;
  flex: 1;
  gap: 38px;
}
.ranked {
  flex: 1.25;
}
.durations {
  flex: 1;
  position: relative;
}
.axis,
.duration-key {
  height: var(--axis);
  color: var(--oa-muted);
  font-size: 11px;
  white-space: nowrap;
}
.axis span {
  width: 0;
  display: flex;
  justify-content: center;
}
.routes {
  position: relative;
}
.routes svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.routes path {
  fill: none;
  vector-effect: non-scaling-stroke;
  cursor: pointer;
}
.route button {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 32px;
  justify-content: center;
  height: 28px;
  padding: 2px 5px;
  font: 570 14px var(--oa-mono);
  background: var(--oa-bg);
  border-radius: 20px;
}
.route .rank-name {
  display: none;
}
.route.hot button,
.bar-row.hot {
  color: var(--oa-accent);
  font-weight: 730;
}
.bar-row {
  width: 100%;
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  height: var(--seat);
  font: 550 13px var(--oa-mono);
  color: var(--oa-pine);
}
.bar-row b:last-child {
  min-width: 5ch;
  text-align: right;
}
.only-reader {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.range {
  flex: 1;
  height: 13px;
  position: relative;
}
.range i {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: currentColor;
  opacity: 0.29;
  border-radius: 1px;
}
.range i + i {
  opacity: 0.96;
  height: 5px;
  top: 4px;
}
.bar-row.related .range {
  box-shadow: inset 2px 0 var(--oa-blue);
}
.explain {
  gap: 16px;
  align-items: baseline;
}
.explain p {
  max-width: 48%;
  font-size: 11px;
}
@media (max-width: 1190px) {
  .rank-intro p {
    font-size: 12px;
  }
  .ranking {
    gap: 30px;
  }
  .route button,
  .bar-row {
    font-size: 12px;
  }
  .duration-key span:first-child {
    font-size: 10px;
  }
}
@media (max-width: 1030px) {
  .comparison-plot,
  .explain {
    display: block;
  }
  .ranking {
    margin: 18px 0 8px 92px;
  }
  .route .rank-name {
    display: flex;
    background: none;
    left: -92px;
    transform: translateY(-50%);
    justify-content: flex-start;
  }
  .explain p {
    max-width: none;
    margin-top: 10px;
  }
  .rank-intro {
    align-items: start;
  }
  .comparison {
    --seat: 40px;
  }
}
@media (max-width: 760px) {
  .rank-intro {
    display: block;
    margin: 15px 0;
  }
  .rank-intro p {
    margin-top: 8px;
    max-width: none;
  }
  .ranking {
    margin-left: 66px;
  }
  .route .rank-name {
    left: -66px;
    font-size: 11px;
  }
  .duration-key span:first-child {
    display: none;
  }
  .duration-key {
    justify-content: end;
  }
  .bar-row {
    font-size: 10px;
    gap: 4px;
  }
  .route button {
    font-size: 11px;
    min-width: 21px;
    padding: 0 2px;
  }
  .ranked {
    flex: 1.3;
  }
  .ranking {
    gap: 22px;
  }
  .bar-row b:last-child {
    min-width: 3ch;
  }
}
</style>
