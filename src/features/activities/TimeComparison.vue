<script setup lang="ts">
import { computed } from 'vue'
import { shortName } from '../../shared/labels'
import { fmt, useAtlas } from './atlas'
import { members } from '../../shared/store'
const a = useAtlas()
const sorted = computed(() => {
  const time = a.travel.hasTime
  const rows = a.people.map((p) => ({
    name: p.name,
    values: [p.stances, p.trips, time ? p.coveredMinutes! : p.visits],
  }))
  const orders = [0, 1, 2].map((i) => [...rows].sort((l, r) => r.values[i] - l.values[i]))
  return orders[0].map((p) => ({ ...p, ranks: orders.map((list) => list.indexOf(p)) }))
})
const axes = computed(() => ['会议参与', '行程数', a.travel.hasTime ? '推断分钟' : '到访次数'])
const ramp = ['#48828a', '#946395', '#476578', '#556fa8', '#0c8276', '#af6226']
const tint = (name: string) => ramp[members.indexOf(name) % ramp.length]
const bars = computed(() =>
  a.people.map((p) => ({
    name: p.name,
    total: a.travel.hasTime ? p.coveredMinutes! : p.trips,
    seen: a.travel.hasTime ? p.observedMinutes! : p.tripsWithVisits,
  })),
)
const maxValue = computed(() => Math.max(1, ...bars.value.map((b) => b.total)))
const hovered = computed(() => a.people.find((p) => a.hovered('member', p.name))?.name)
const point = (rank: number) => (rank + 0.5) * 32
function path(ranks: number[]) {
  const [a, b, c] = ranks.map(point)
  return 'M0 ' + a + ' C22 ' + a + ' 28 ' + b + ' 50 ' + b + ' S78 ' + c + ' 100 ' + c
}
function spotlight(name: string) {
  return (hovered.value ?? a.focus) === name
}
</script>

<template>
  <div class="oa-surface compare-time">
    <section>
      <div class="oa-line">
        <h2>参会多，出行也多吗？</h2>
        <span class="oa-hint">各列从高到低 · 点人联动</span>
      </div>
      <div class="ranking">
        <div class="axis">
          <span v-for="label in axes" :key="label">{{ label }}</span>
        </div>
        <div class="slopes" :style="{ height: 32 * sorted.length + 'px' }">
          <svg :viewBox="'0 0 100 ' + sorted.length * 32" preserveAspectRatio="none" aria-hidden="true">
            <g
              v-for="p in sorted"
              :key="p.name"
              @pointerenter="a.hover('member', p.name)"
              @pointerleave="a.clearHover()"
              @click="a.selectPerson(p.name)"
            >
              <path
                :d="path(p.ranks)"
                stroke="transparent"
                stroke-width="12"
                vector-effect="non-scaling-stroke"
              />
              <path
                :d="path(p.ranks)"
                :stroke="tint(p.name)"
                :stroke-width="spotlight(p.name) ? 4 : 2.6"
                :opacity="(hovered || a.focus) && !spotlight(p.name) ? 0.16 : 0.78"
                vector-effect="non-scaling-stroke"
              />
            </g>
          </svg>
          <div
            v-for="p in sorted"
            :key="p.name"
            class="route"
            :class="{ dim: (hovered || a.focus) && !spotlight(p.name), hot: spotlight(p.name) }"
          >
            <button
              class="rank-name"
              :title="p.name"
              :style="{ top: point(p.ranks[0]) + 'px' }"
              @click="a.selectPerson(p.name)"
              @pointerenter="a.hover('member', p.name)"
              @pointerleave="a.clearHover()"
            >
              <i :style="{ background: tint(p.name) }" />{{ shortName(p.name) }}
            </button>
            <button
              v-for="(rank, i) in p.ranks"
              :key="i"
              :style="{ top: point(rank) + 'px', left: i * 50 + '%', color: tint(p.name) }"
              :aria-label="p.name + ' · ' + axes[i] + ' ' + p.values[i]"
              :title="p.name + ' · ' + axes[i] + ' ' + p.values[i]"
              @click="a.selectPerson(p.name)"
              @pointerenter="a.hover('member', p.name)"
              @pointerleave="a.clearHover()"
            >
              {{ fmt(p.values[i]) }}
            </button>
          </div>
        </div>
      </div>
      <p class="oa-hint">同值按姓名排列。会议按讨论、计划参与记录计数，无法推断参会时长。</p>
    </section>
    <section>
      <div class="oa-line">
        <h2>{{ a.travel.hasTime ? '出行时间覆盖' : '行程地点覆盖' }}</h2>
        <span class="oa-hint">{{
          a.travel.hasTime ? '按人合并重叠区间 · 分钟' : '仅比较可见数量 · 次'
        }}</span>
      </div>
      <div class="bar-label">
        <span
          ><i />{{ a.travel.hasTime ? '推断起止' : '全部行程' }}
          {{ fmt(a.summary.coveredMinutes ?? a.summary.trips) }}</span
        >
        <span
          ><i />{{ a.travel.hasTime ? '首末观测' : '有到访' }}
          {{ fmt(a.summary.observedMinutes ?? a.summary.tripsWithVisits) }}</span
        >
      </div>
      <button
        v-for="b in bars"
        :key="b.name"
        class="bar-row"
        :class="{ hot: spotlight(b.name), related: a.marked('member', b.name) }"
        :data-duration="b.name"
        @click="a.selectPerson(b.name)"
        @pointerenter="a.hover('member', b.name)"
        @pointerleave="a.clearHover()"
      >
        <span>{{ shortName(b.name) }}</span>
        <div>
          <i :style="{ width: (b.total / maxValue) * 100 + '%' }" /><i
            :style="{ width: (b.seen / maxValue) * 100 + '%' }"
          />
        </div>
        <b>{{ fmt(b.total) }}</b
        ><b>{{ fmt(b.seen) }}</b>
      </button>
      <p class="oa-hint">
        {{
          a.travel.hasTime
            ? '推断从记录起点算起，观测从首次到访算起。两者都含记录空白，不能当作公务工时。'
            : '当前材料或地点筛选无法支持完整区间估计。选择记者版并清除地点筛选后可比较时间。'
        }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.compare-time {
  display: grid;
  grid-template-columns: 1.19fr 1fr;
  min-width: 0;
  margin-top: var(--oa-space);
}
.compare-time section {
  padding: 16px clamp(14px, 1.5vw, 25px);
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.compare-time section + section {
  border-left: 1px solid var(--oa-line);
}
.ranking {
  margin: 10px 34px 0 98px;
  position: relative;
}
.axis {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #577277;
  white-space: nowrap;
  line-height: 25px;
}
.axis span {
  width: 0;
  display: flex;
  justify-content: center;
}
.slopes {
  position: relative;
  background: linear-gradient(to bottom, transparent 31px, #edf3f3 31px) 0 0/100% 32px;
}
.slopes svg {
  position: absolute;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.slopes path {
  fill: none;
  cursor: pointer;
}
.route button {
  position: absolute;
  transform: translate(-50%, -50%);
  border-radius: 5px;
  min-width: 32px;
  height: 23px;
  padding: 2px 6px;
  background: white;
  border: 1px solid #dbe6e6;
  font-size: 12px;
  letter-spacing: -0.012em;
  font-weight: 650;
}
.route .rank-name {
  transform: translateY(-50%);
  left: -98px;
  font-weight: 540;
  border: none;
  background: none;
}
.rank-name i,
.bar-label i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.route.dim {
  opacity: 0.49;
}
.route.hot button {
  font-weight: 730;
  background: #e9f4f2;
}
.route.hot button:not(.rank-name) {
  border-color: currentColor;
}
.bar-label,
.bar-label span {
  display: flex;
  align-items: center;
  gap: 6px;
}
.bar-label {
  margin-top: 10px;
  justify-content: flex-end;
  gap: 14px;
  font-size: 11px;
  color: #4e696f;
  line-height: 25px;
}
.bar-label i {
  display: inline-block;
  border-radius: 2px;
  background: #93b5c7;
}
.bar-label span + span i {
  background: #08776b;
}
.bar-row {
  display: grid;
  grid-template-columns: 54px 1fr 54px 54px;
  text-align: right;
  align-items: center;
  height: 32px;
  font-size: 12px;
  border-bottom: 1px solid #edf3f3;
  border-radius: 4px;
  gap: 10px;
}
.bar-row span {
  text-align: left;
  padding-left: 3px;
}
.bar-row div {
  display: grid;
  gap: 2px;
}
.bar-row i {
  height: 6px;
  background: #93b5c7;
  border-radius: 0 2px 2px 0;
}
.bar-row i + i {
  background: #08776b;
}
.bar-row b {
  color: #4f7180;
  font-weight: 570;
}
.bar-row b + b {
  color: #075d52;
}
.bar-row.hot,
.bar-row:hover {
  background: #e9f4f2;
}
.bar-row.related {
  box-shadow: inset 2px 0 #3879ad;
}
.compare-time p {
  font-size: 11px;
  padding-top: 9px;
  margin-top: auto;
}
@media (max-width: 930px) {
  .compare-time {
    grid-template-columns: 1fr 1fr;
  }
  .bar-row {
    grid-template-columns: 50px 1fr 42px 42px;
    gap: 5px;
  }
  .routing {
    font-size: 10px;
  }
}
@media (max-width: 760px) {
  .compare-time {
    grid-template-columns: 1fr;
  }
  .compare-time section + section {
    border-left: none;
    border-top: 1px solid var(--oa-line);
  }
  .ranking {
    margin-left: 80px;
  }
  .route .rank-name {
    left: -80px;
  }
  .axis {
    font-size: 10px;
  }
  .bar-label {
    flex-wrap: wrap;
    gap: 0 12px;
  }
  .route button,
  .bar-row {
    font-size: 11px;
  }
}
</style>
