<script setup lang="ts">
import { computed } from 'vue'
import { signed, shortName } from '../../shared/labels'
import { classify } from './model'
import { type OrderAudit } from './orders'
const props = defineProps<{ audit: OrderAudit; order: string[]; selected?: string }>()
const emit = defineEmits<{ use: [names: string[]]; pick: [name: string] }>()
const span = computed(
  () =>
    Math.max(0.01, ...props.audit.people.flatMap((p) => [Math.abs(p.min ?? 0), Math.abs(p.max ?? 0)])) * 1.04,
)
const x = (v: number) => 50 + (v / span.value) * 50
const domain = computed(() => {
  const values = props.audit.paths.flatMap((p) => p.additions.flatMap((d) => [d.before ?? 0, d.after ?? 0]))
  return { high: Math.max(0, ...values), low: Math.min(0, ...values) }
})
const y = (g: number) =>
  8 + (58 * (domain.value.high - g)) / Math.max(0.01, domain.value.high - domain.value.low)
const ribbons = computed(() =>
  props.audit.paths.map((p) => {
    const nodes = [{ name: '起点', after: p.additions[0].before, flipped: false }, ...p.additions]
    const points = nodes.map((d, j) => ({
      ...d,
      x: 22 + (186 * j) / (nodes.length - 1),
      y: d.after === null ? null : y(d.after),
    }))
    const arcs = points.slice(1).flatMap((b, i) => {
      const a = points[i]
      if (a.y === null || b.y === null) return []
      const half = (a.x + b.x) / 2
      return [
        {
          id: b.name,
          path:
            'M' + a.x + ' ' + a.y + ' C' + half + ' ' + a.y + ' ' + half + ' ' + b.y + ' ' + b.x + ' ' + b.y,
          flipped: b.flipped,
        },
      ]
    })
    return { ...p, points, arcs }
  }),
)
</script>
<template>
  <div class="orders">
    <div class="axis story-note">
      <span>补回委员</span>
      <div>
        <span>−{{ span.toFixed(2) }}</span
        ><span>本步变化</span><span>+{{ span.toFixed(2) }}</span>
      </div>
      <span>平均变化</span><span>跨零 / 可比</span>
    </div>
    <button
      v-for="p in audit.people"
      :key="p.name"
      class="effect"
      :data-effect="p.name"
      :aria-pressed="p.name === selected"
      @click="emit('pick', p.name)"
    >
      <strong>{{ shortName(p.name) }}</strong>
      <div class="track">
        <i
          v-if="p.min !== null && p.max !== null"
          class="range"
          :style="{ left: x(p.min) + '%', width: x(p.max) - x(p.min) + '%' }"
        ></i>
        <template v-for="(v, k) in p.steps" :key="k">
          <i
            v-if="v.shift !== null"
            class="dot"
            :class="classify(v.shift)"
            :style="{ left: x(v.shift) + '%', top: ((k + 0.5) / p.steps.length) * 100 + '%' }"
          ></i>
        </template>
      </div>
      <span :class="classify(p.average)">{{ signed(p.average) }}</span>
      <span>{{ p.count ? p.crossings + ' / ' + p.count : '不可比' }}</span>
    </button>
    <p class="story-note">
      一行对应一人，每个点是一种顺序下的增量，横线覆盖最小至最大值。仅当全部顺序可比时计算平均。
    </p>
    <div class="story-line overview">
      <b>分差在哪一步跨过零线？</b><span class="story-note">圈出发生反转的一步。点小图按此顺序重算</span>
    </div>
    <div class="multiples">
      <button
        v-for="p in ribbons"
        :key="p.key"
        class="sequence"
        :data-order="p.key"
        :aria-pressed="p.key === order.join('|')"
        @click="emit('use', p.names)"
        :aria-label="
          p.points.map((d) => d.name + ' ' + signed(d.after) + (d.flipped ? ' 跨零' : '')).join('，')
        "
      >
        <svg viewBox="0 0 230 76" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="230" :y1="y(0)" :y2="y(0)" stroke="var(--book-hair)" stroke-dasharray="3 3" />
          <path
            v-for="a in p.arcs"
            :key="a.id"
            :d="a.path"
            fill="none"
            :stroke="a.flipped ? 'var(--book-action)' : 'var(--book-muted)'"
            :stroke-width="a.flipped ? 2.5 : 1"
          />
        </svg>
        <span
          v-for="d of p.points"
          :key="d.name"
          class="cap"
          :style="{ left: d.x / 2.3 + '%' }"
          :class="{ flip: d.flipped, chosen: d.name === selected }"
        >
          <i v-if="d.y !== null" :class="classify(d.after)" :style="{ top: d.y / 0.76 + '%' }"></i>
          <strong>{{ shortName(d.name) }}</strong
          ><small>{{ d.after === null ? '—' : signed(d.after) }}</small>
        </span>
      </button>
    </div>
  </div>
</template>
<style scoped>
.orders {
  font-variant-numeric: tabular-nums;
}
.axis,
.effect {
  display: grid;
  grid-template-columns: 74px 1fr 85px 82px;
  gap: 12px;
  text-align: right;
  align-items: center;
  width: 100%;
}
.axis > span:first-child,
.effect strong {
  text-align: left;
}
.axis div {
  display: flex;
  justify-content: space-between;
}
.effect {
  height: 57px;
}
.effect:hover,
.effect[aria-pressed='true'] {
  background: var(--ghost);
}
.track {
  position: relative;
  height: 41px;
  background: linear-gradient(
    90deg,
    transparent calc(50% - 0.5px),
    var(--book-muted) calc(50% - 0.5px),
    var(--book-muted) calc(50% + 0.5px),
    transparent calc(50% + 0.5px)
  );
}
.range {
  position: absolute;
  top: 50%;
  height: 2px;
  background: var(--book-muted);
  transform: translateY(-50%);
}
.dot {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  transform: translate(-50%, -50%);
}
.effect > span,
.sequence b {
  font: 600 13px var(--book-mono);
}
.overview {
  margin-top: 19px;
  margin-bottom: 4px;
}
.multiples {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 17px 24px;
  margin: 15px 0 7px;
}
.sequence {
  position: relative;
  height: 69px;
  display: block;
  margin-bottom: 49px;
}
.sequence svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.sequence svg * {
  vector-effect: non-scaling-stroke;
}
.sequence:before {
  content: '';
  position: absolute;
  left: -2%;
  right: -2%;
  top: -6px;
  bottom: -49px;
  border-top: 1px solid transparent;
}
.sequence:hover:before,
.sequence[aria-pressed='true']:before {
  border-color: var(--book-action);
  background: linear-gradient(var(--ghost), transparent);
}
.cap {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  bottom: 0;
  text-align: center;
  white-space: nowrap;
}
.cap i {
  position: absolute;
  left: 50%;
  width: 8px;
  height: 8px;
  background: currentColor;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}
.cap.flip i {
  outline: 1px solid var(--book-action);
  outline-offset: 3px;
}
.cap strong {
  display: block;
  margin-top: 76px;
  line-height: 17px;
  font-size: 12px;
  font-weight: 500;
}
.cap small {
  display: block;
  font: 11px/1.4 var(--book-mono);
}
.cap.flip strong {
  color: var(--book-action);
  font-weight: 700;
}
.chosen strong {
  text-decoration: underline;
  text-underline-offset: 2px;
}
@media (max-width: 1240px) {
  .multiples {
    gap: 15px;
  }
  .cap small {
    font-size: 10px;
  }
  .cap strong {
    font-size: 11px;
  }
}
@media (max-width: 1080px) {
  .multiples {
    grid-template-columns: repeat(2, 1fr);
  }
  .axis,
  .effect {
    grid-template-columns: 58px 1fr 66px 68px;
    gap: 8px;
  }
}
@media (max-width: 550px) {
  .axis div > span:not(:nth-child(2)) {
    display: none;
  }
  .axis div {
    justify-content: center;
  }
  .effect > span {
    font-size: 11px;
  }
  .multiples {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .cap strong {
    font-size: 13px;
  }
  .cap small {
    font-size: 12px;
  }
}
</style>
