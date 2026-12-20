<script setup lang="ts">
import { computed } from 'vue'
import { score, type FullScoreOptions } from '../../shared/analytics'
import { signed, shortName, sourceName } from '../../shared/labels'
import { classify, type restoreEvidence } from './model'
const props = defineProps<{
  series: ReturnType<typeof restoreEvidence>
  options: FullScoreOptions
  selected?: string
}>()
const emit = defineEmits<{ pick: [name: string] }>()
const other = computed(() => (props.options.weighting === 'record' ? 'meeting' : 'record'))
const x = (i: number) =>
  props.series.steps.length === 1 ? 50 : 7 + (i * 86) / (props.series.steps.length - 1)
const steps = computed(() =>
  props.series.steps.map((step, i) => ({
    name: step.name,
    title: i ? shortName(step.name) : sourceName[props.series.source],
    extra: step.added.length,
    primary: step.result.gap,
    secondary: score(step.rows, { ...props.options, weighting: other.value }).gap,
    total: step.rows.length,
    isUnion: step.isUnion,
    x: x(i),
  })),
)
const limit = computed(() =>
  Math.max(
    0.1,
    Math.ceil(
      Math.max(...steps.value.flatMap((s) => [Math.abs(s.primary ?? 0), Math.abs(s.secondary ?? 0)])) * 10,
    ) / 10,
  ),
)
const y = (g: number) => 50 - (g / limit.value) * 39
const firstDisagreement = computed(() =>
  steps.value.find((p) => p.primary !== null && p.secondary !== null && p.primary * p.secondary < 0),
)
const connectors = computed(() =>
  steps.value.slice(1).flatMap((b, i) => {
    const a = steps.value[i]
    return (['primary', 'secondary'] as const).flatMap((key) => {
      const f = a[key],
        t = b[key]
      if (f === null || t === null) return []
      const ym = y(f),
        yn = y(t),
        d = (b.x - a.x) * 0.4
      const curve =
        'M' + a.x + ' ' + ym + ' C' + (a.x + d) + ' ' + ym + ' ' + (b.x - d) + ' ' + yn + ' ' + b.x + ' ' + yn
      return [{ curve, key, i, shade: curve + ' L' + b.x + ' 50 L' + a.x + ' 50 Z', crossed: f * t < 0 }]
    })
  }),
)
</script>
<template>
  <div class="paths">
    <div class="story-line key">
      <span><i />{{ options.weighting === 'record' ? '逐条等权' : '按人场合并' }} · 当前</span>
      <span><i class="alt" />{{ other === 'record' ? '逐条等权' : '按人场合并' }} · 对照</span>
      <span v-if="firstDisagreement" class="discord"
        >{{ firstDisagreement.title }} · {{ signed(firstDisagreement.primary) }} /
        {{ signed(firstDisagreement.secondary) }}</span
      ><span v-else>累计分差</span>
    </div>
    <div class="plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="rising" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
            <stop offset="49.99%" stop-color="var(--tour)" />
            <stop offset="50%" stop-color="var(--fish)" />
          </linearGradient>
        </defs>
        <path class="horizons" d="M0 11H100 M0 89H100 M0 50H100" />
        <path
          v-for="s of steps"
          :key="s.name"
          :d="'M' + s.x + ' 0V100'"
          stroke="var(--thread)"
          stroke-dasharray="2 4"
        />
        <g v-for="p of connectors" :key="p.key + p.i">
          <path v-if="p.key === 'primary'" :d="p.shade" fill="url(#rising)" opacity=".1" />
          <path :d="p.curve" :class="p.key" :data-crossing="p.crossed" />
        </g>
      </svg>
      <span class="tick upper">+{{ limit }}</span
      ><span class="tick zero">0</span><span class="tick lower">−{{ limit }}</span>
      <button
        v-for="(p, i) of steps"
        :key="p.name"
        class="point"
        :class="classify(p.primary)"
        :style="{ left: p.x + '%', width: Math.min(21, 80 / steps.length) + '%' }"
        :data-addition="i ? p.name : undefined"
        :aria-pressed="!!i && p.name === selected"
        @click="emit('pick', p.name)"
        :aria-label="
          (i ? '补入 ' + p.name + ' ' + p.extra + ' 条' : p.title) +
          '，累计分差 ' +
          signed(p.primary) +
          '，对照 ' +
          signed(p.secondary)
        "
      >
        <i v-if="p.secondary !== null" class="alt-ring" :style="{ top: y(p.secondary) + '%' }" />
        <i v-if="p.primary !== null" class="spot" :style="{ top: y(p.primary) + '%' }" />
        <b class="value" :style="{ top: (p.primary === null ? 50 : y(p.primary)) + '%' }">{{
          signed(p.primary)
        }}</b>
        <span class="label-step"
          >{{ i ? '＋ ' : '' }}{{ p.title
          }}<small>{{ i ? '补 ' + p.extra + ' 条' : p.extra + ' 条' }}</small></span
        >
        <small class="ref-value">{{ signed(p.secondary) }}</small>
        <span v-if="firstDisagreement === p" class="callout" :class="{ low: (p.primary ?? 0) > limit * 0.52 }"
          >方向开始相反</span
        >
      </button>
    </div>
  </div>
</template>
<style scoped>
.paths {
  margin-top: 4px;
}
.key {
  font-size: 12px;
  color: var(--book-muted);
  gap: 12px;
}
.key span {
  display: flex;
  align-items: center;
  gap: 8px;
}
.key i {
  width: 24px;
  border-top: 3px solid var(--book-tide);
}
.key i.alt {
  border-top: 2px dashed var(--book-muted);
}
.plot {
  position: relative;
  height: clamp(194px, 28vh, 340px);
  margin: 28px 18px 90px 47px;
}
svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
path {
  fill: none;
  vector-effect: non-scaling-stroke;
}
path[fill] {
  fill: url(#rising);
}
.horizons {
  stroke: var(--muteline);
}
.primary {
  stroke: url(#rising);
  stroke-width: 4;
  stroke-linecap: round;
}
.secondary {
  stroke: var(--book-muted);
  stroke-width: 1.7;
  stroke-dasharray: 5 5;
}
.point {
  position: absolute;
  top: 0;
  height: 100%;
  transform: translateX(-50%);
  display: block;
  white-space: nowrap;
}
.tick {
  position: absolute;
  right: 101%;
  transform: translateY(-50%);
  font: 11px var(--book-mono);
  color: var(--book-muted);
}
.upper {
  top: 11%;
}
.lower {
  top: 89%;
}
.zero {
  top: 50%;
}
.spot,
.alt-ring,
.value,
.label-step,
.ref-value {
  position: absolute;
  left: 50%;
  transform: translate(-50%, -50%);
}
.spot,
.alt-ring {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: currentColor;
  border: 2px solid var(--book-bg);
  transition: top 0.32s ease-out;
}
.alt-ring {
  border-color: var(--book-muted);
  background: var(--book-bg);
  width: 9px;
  height: 9px;
}
.point[aria-pressed='true'] .spot,
.point:hover .spot {
  outline: 1px solid currentColor;
  outline-offset: 4px;
}
.value {
  font:
    650 clamp(17px, 1.5vw, 26px) var(--book-nums, Georgia),
    serif;
  transform: translate(-50%, calc(-100% - 11px));
  background: var(--book-bg);
  padding: 1px 5px;
}
.point.fishing .value {
  transform: translate(-50%, 11px);
}
.label-step {
  top: calc(100% + 40px);
  font-weight: 630;
  color: var(--book-ink);
}
.label-step small {
  display: block;
  height: 20px;
  padding-top: 2px;
  font-size: 11px;
}
.ref-value {
  top: calc(100% + 75px);
  font: 12px var(--book-mono);
  color: var(--book-muted);
}
.callout.low {
  top: 94%;
  transform: translateX(-50%);
}
.discord {
  color: var(--book-action);
  font-weight: 660;
}
.callout {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -65%);
  font-size: 11px;
  font-weight: 560;
  color: var(--book-action);
  border-bottom: 1px solid;
  padding: 2px 4px;
}
.point[aria-pressed='true'] .label-step,
.point:hover .label-step {
  color: var(--book-action);
}
@media (max-width: 610px) {
  .key {
    font-size: 10px;
    gap: 7px;
  }
  .key i {
    width: 14px;
  }
  .key span {
    gap: 4px;
  }
  .plot {
    margin-inline: 30px 12px;
    height: 205px;
  }
  .label-step {
    font-size: 11px;
  }
  .value {
    font-size: 15px;
  }
  .tick,
  .ref-value {
    font-size: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .spot,
  .alt-ring {
    transition: none;
  }
}
</style>
