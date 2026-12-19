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
      <b>按补回顺序看每一步</b><span class="story-note">点击一行回到瀑布图</span>
    </div>
    <button
      class="sequence"
      v-for="(p, i) of audit.paths"
      :key="p.key"
      :data-order="p.key"
      :aria-pressed="p.key === order.join('|')"
      @click="emit('use', p.names)"
    >
      <small>0{{ i + 1 }}</small>
      <span v-for="s of p.additions" :key="s.name" :class="{ flip: s.flipped }"
        >{{ shortName(s.name) }} <b :class="classify(s.after)">{{ signed(s.after) }}</b></span
      >
    </button>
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
.sequence {
  width: 100%;
  gap: 8px;
  display: flex;
  border-top: 1px solid var(--muteline);
  min-height: 37px;
  padding: 3px 6px;
}
.sequence:hover,
.sequence[aria-pressed='true'] {
  background: var(--ghost);
  outline-offset: -1px;
}
.sequence[aria-pressed='true'] {
  box-shadow: inset 2px 0 var(--book-action);
}
.sequence span {
  flex: 1;
  text-align: center;
}
.sequence b {
  margin-left: 6px;
}
.flip {
  font-weight: 680;
}
.flip:after {
  content: '跨零';
  margin-left: 6px;
  color: var(--book-action);
  font-size: 11px;
}
@media (max-width: 1080px) {
  .sequence {
    font-size: 12px;
  }
  .sequence b {
    font-size: 11px;
  }
  .axis,
  .effect {
    grid-template-columns: 58px 1fr 66px 68px;
    gap: 8px;
  }
  .flip:after {
    content: '*';
  }
}
@media (max-width: 570px) {
  .sequence b {
    display: block;
    margin: 4px 0 0;
  }
  .sequence span {
    position: relative;
  }
  .flip:after {
    position: absolute;
    right: 0;
    top: 0;
  }
  .axis div > span:not(:nth-child(2)) {
    display: none;
  }
  .axis div {
    justify-content: center;
  }
  .effect > span {
    font-size: 11px;
  }
}
</style>
