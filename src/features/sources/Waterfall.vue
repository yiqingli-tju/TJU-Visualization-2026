<script setup lang="ts">
import { computed } from 'vue'
import { signed, shortName, sourceName } from '../../shared/labels'
import { classify } from './model'
import { moved, type Series } from './orders'

const props = defineProps<{ series: Series; selected?: string }>()
const emit = defineEmits<{ pick: [name: string] }>()
const chart = computed(() => {
  const { steps, source, full } = props.series
  const points = steps.flatMap((x) => (x.result.gap === null ? [] : [x.result.gap]))
  const high = Math.max(0, ...points)
  const low = Math.min(0, ...points)
  const span = Math.max(0.1, high - low)
  const y = (v: number) => 16 + (68 * (high - v)) / span
  const zero = y(0)
  const cols = steps.map((s, i) => {
    const g = s.result.gap,
      delta = i ? moved(steps[i - 1].result, s.result) : undefined
    return {
      name: s.name,
      label: i ? shortName(s.name) : sourceName[source],
      num: s.added.length,
      a: delta ? delta.before : 0,
      b: g,
      val: delta ? delta.shift : g,
      flip: !!delta?.flipped,
      anchor: i === 0,
    }
  })
  cols.push({
    name: 'journalist',
    label: '记者版',
    num: props.series.all.length,
    a: 0,
    b: full.gap,
    val: full.gap,
    flip: false,
    anchor: true,
  })
  const bars = cols.map((d, i) => {
    const start = d.a === null ? null : y(d.a),
      end = d.b === null ? null : y(d.b)
    return {
      ...d,
      start,
      end,
      below: d.b !== null && d.b < 0,
      labelY: end === null ? 48 : d.b! < 0 ? Math.max(start ?? end, end) : Math.min(start ?? end, end),
      link: end !== null && i < cols.length - 1,
      top: start === null || end === null ? null : Math.min(start, end),
      height: start === null || end === null ? 0 : Math.abs(start - end),
    }
  })
  return { bars, zero }
})
</script>
<template>
  <div class="bridge" data-waterfall>
    <div class="story-line story-note">
      <span>大字读分差，下方读变化量</span>
      <span class="bridge-legend"><b class="tourism">↑ 上升</b><b class="fishing">↓ 下降</b></span>
    </div>
    <div class="bars" :style="{ '--zero': chart.zero + '%' }">
      <span class="zero">0</span>
      <div
        v-for="bar in chart.bars"
        :key="bar.name"
        class="bar-unit"
        :style="{ '--pos': (bar.end ?? chart.zero) + '%' }"
      >
        <span v-if="bar.link" class="joint" />
        <component
          :is="bar.anchor ? 'div' : 'button'"
          class="bar"
          :class="[classify(bar.val), { anchor: bar.anchor, flip: bar.flip }]"
          :aria-pressed="bar.anchor ? undefined : bar.name === selected"
          :data-addition="bar.anchor ? undefined : bar.name"
          :aria-label="
            bar.anchor
              ? undefined
              : '补入 ' +
                bar.name +
                ' ' +
                bar.num +
                ' 条，本步变化 ' +
                signed(bar.val) +
                '，补后分差 ' +
                signed(bar.b)
          "
          @click="!bar.anchor && emit('pick', bar.name)"
        >
          <span
            v-if="bar.top !== null"
            class="fill"
            :style="{ top: bar.top + '%', height: bar.height + '%' }"
          ></span>
          <span v-else-if="bar.end !== null" class="incomplete"></span>
          <strong
            class="number"
            :class="[classify(bar.b), { down: bar.below }]"
            :style="{ top: bar.labelY + '%' }"
            >{{ bar.b === null ? '不可比' : signed(bar.b) }}</strong
          >
          <span class="foot">
            <strong>{{ bar.label }}</strong>
            <small>{{ bar.anchor ? '' : '补 ' }}{{ bar.num }} 条</small>
            <span v-if="bar.anchor" class="base">{{ bar.name === 'journalist' ? '终点' : '起点' }}</span>
            <span v-else :class="classify(bar.val)" :data-shift="bar.name">{{
              bar.val === null ? '—' : signed(bar.val)
            }}</span>
          </span>
        </component>
      </div>
      <span class="total">变化</span>
    </div>
  </div>
</template>
<style scoped>
.bridge-legend {
  display: flex;
  gap: 18px;
}
.bars {
  margin: 12px 0 89px 31px;
  display: flex;
  position: relative;
  height: clamp(196px, 27vh, 320px);
  border-bottom: 1px solid var(--book-hair);
}
.zero {
  position: absolute;
  width: 100%;
  top: var(--zero);
  left: 0;
  line-height: 0;
  color: var(--book-muted);
  text-indent: -18px;
  font: 12px/0 var(--book-mono);
  border-top: 1px solid var(--book-muted);
}
.bar-unit {
  flex: 1 1 0;
  position: relative;
  min-width: 0;
}
.bar {
  width: 100%;
  height: 100%;
  display: block;
  position: relative;
  text-align: center;
}
.bar:before {
  position: absolute;
  inset: 0 3%;
  content: '';
  border-top: 2px solid transparent;
}
button.bar[aria-pressed='true']:before,
button.bar:hover:before {
  background: linear-gradient(180deg, var(--ghost), transparent 98%);
  border-color: currentColor;
}
.fill {
  position: absolute;
  left: 24%;
  width: 52%;
  background: currentColor;
  min-height: 2px;
}
.anchor .fill {
  background: repeating-linear-gradient(-48deg, transparent 0 3px, currentColor 3px 4px);
  border: 1.5px solid;
}
.flip .fill:after {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  bottom: 0;
  content: '';
  background: linear-gradient(100deg, transparent, #ffffff25);
}
.joint {
  position: absolute;
  top: var(--pos);
  width: 48%;
  left: 76%;
  border-top: 1px dashed var(--book-muted);
}
.incomplete {
  position: absolute;
  width: 44%;
  left: 28%;
  top: var(--pos);
  border-top: 2px dotted;
}
.number {
  position: absolute;
  left: 50%;
  transform: translate(-50%, calc(-100% - 4px));
  font:
    600 clamp(18px, 1.7vw, 27px) / 1.3 Georgia,
    serif;
  white-space: nowrap;
  padding: 0 3px;
}
.number.down {
  transform: translate(-50%, 4px);
}
.foot {
  position: absolute;
  top: calc(100% + 13px);
  width: 100%;
  left: 0;
  display: grid;
  gap: 3px;
  text-align: center;
  color: var(--book-ink);
  font-size: 14px;
  white-space: nowrap;
}
.foot span {
  font: 600 14px/1.7 var(--book-mono);
}
.foot span.base {
  color: var(--book-muted);
  font: 12px/1.7 system-ui;
}
.foot small {
  font-size: 12px;
  color: var(--book-muted);
}
.total {
  position: absolute;
  top: calc(100% + 67px);
  font-size: 11px;
  color: var(--book-muted);
  left: -28px;
}
.bar[aria-pressed='true'] .foot strong,
.bar:hover .foot strong {
  color: var(--book-action);
  text-decoration: underline;
  text-underline-offset: 4px;
}
@media (max-width: 620px) {
  .bars {
    margin: 8px 0 76px 14px;
    height: 203px;
  }
  .zero {
    text-indent: -11px;
  }
  .number {
    font-size: clamp(12px, 3.7vw, 17px);
    padding: 0;
  }
  .foot {
    font-size: 11px;
  }
  .foot span,
  .foot small {
    font-size: 10px;
  }
  .total {
    display: none;
  }
}
@media (min-width: 790px) and (max-width: 1010px) {
  .number {
    font-size: 16px;
  }
  .foot {
    font-size: 12px;
  }
}
</style>
