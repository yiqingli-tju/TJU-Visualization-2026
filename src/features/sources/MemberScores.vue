<script setup lang="ts">
import { computed } from 'vue'
import { signed, shortName, sourceName } from '../../shared/labels'
import { useInvestigation } from '../../shared/store'
import { classify, coverage } from './model'
import type { Source } from '../../shared/types'
const s = useInvestigation()
const emit = defineEmits<{ trace: []; restore: [] }>()
const sides = ['tourism', 'fishing'] as const
const parties = ['TROUT', 'FILAH', 'journalist'] as const
const at = (v: number) => 50 + v * 46
const columns = computed(() => {
  const ref = coverage(s.query, { ...s.options, memberEqual: false })
  return ref.people
    .map(({ name, total, cells }) => {
      const current = cells.find((c) => c.source === s.state.source)!
      const all = cells.find((c) => c.source === 'journalist')!
      const sources = parties.map((k) => cells.find((c) => c.source === k)!)
      const result = all.result
      const arcs = sides.flatMap((side) => {
        const data = result[side]
        if (data.mean === null) return []
        const sign = side === 'tourism' ? -1 : 1,
          mid = at(data.mean)
        const counts = new Map<number, number>()
        const marks = data.ids.map((id) => {
          const stance = all.rows.find((x) => x.stance_id === id)!
          const score = stance.sentiment!
          const n = counts.get(score) ?? 0
          counts.set(score, n + 1)
          const sx = at(score),
            endY = 50 + sign * (12 + n * 1.8)
          const turn = sign * (14 + Math.min(22, Math.abs(sx - mid) * 0.45) + n * 1.15)
          return {
            id,
            score,
            px: sx,
            py: endY,
            path: 'M' + mid + ' 50 Q' + (sx + mid) / 2 + ' ' + (50 + turn * 1.9) + ' ' + sx + ' ' + endY,
          }
        })
        return [{ side, mean: data.mean, mid, marks }]
      })
      const close = arcs.length === 2 && Math.abs(arcs[0].mid - arcs[1].mid) < 8
      return { name, total, sources, current, arcs, result, seen: !!current.rows.length, close }
    })
    .sort((a, b) => (b.result.gap ?? -3) - (a.result.gap ?? -3) || a.name.localeCompare(b.name))
})
const missing = computed(() => columns.value.filter((p) => p.total && !p.seen))
function select(name: string, source: Source) {
  s.change('委员评分 · ' + shortName(name) + ' · ' + sourceName[source], {
    source,
    focus: name,
    tab: 'stance',
    missing: false,
    search: '',
    recordId: null,
    highlight: [],
  })
}
function examine(r: (typeof columns.value)[number]) {
  const source = s.state.source
  if (!r.seen && source !== 'journalist') {
    const rows = r.sources[2].rows
    s.change('追查 ' + r.name + ' 的缺失评分', {
      restoration: { source, order: [r.name] },
      restoreChart: 'waterfall',
      tab: 'stance',
      recordId: rows[0].stance_id,
      focus: r.name,
      missing: true,
      search: '',
      highlight: rows.map((x) => ({ kind: 'stance', id: x.stance_id })),
    })
    emit('restore')
  } else {
    s.change('核对 ' + r.name + ' 的委员评分', {
      focus: r.name,
      tab: 'stance',
      missing: false,
      search: '',
      recordId: r.current.result.ids[0] ?? r.current.rows[0]?.stance_id ?? null,
      highlight: r.current.result.ids.map((id) => ({ kind: 'stance', id })),
    })
    emit('trace')
  }
}
</script>
<template>
  <div class="members-study">
    <div class="story-line">
      <p class="story-note">按记者版个人分差从高到低排序。点来源条数切换材料，点右边查明细。</p>
      <div class="legend"><span class="tourism">● 旅游均分</span><span class="fishing">◆ 渔业均分</span></div>
    </div>
    <div class="member lines story-note">
      <span>委员</span>
      <div class="memberships">
        <span v-for="k in parties" :key="k">{{ sourceName[k] }}</span>
      </div>
      <div class="ruler">
        <i v-for="v in [-1, -0.5, 0, 0.5, 1]" :key="v" :style="{ left: at(v) + '%' }">{{
          signed(v, v % 1 ? 1 : 0)
        }}</i>
      </div>
      <span>记者版分差</span><span>当前来源</span>
    </div>
    <div
      class="member"
      v-for="r in columns"
      :key="r.name"
      :data-person-line="r.name"
      :class="{ chosen: s.state.focus === r.name, marked: s.marked('member', r.name) }"
    >
      <button
        class="who"
        @click="s.focus(s.state.focus === r.name ? null : r.name)"
        :aria-pressed="s.state.focus === r.name"
        @pointerenter="s.hover({ kind: 'member', id: r.name })"
        @pointerleave="s.hover(null)"
      >
        {{ shortName(r.name) }}
      </button>
      <div class="memberships">
        <button
          v-for="c in r.sources"
          :key="c.source"
          :data-person-source="c.source + '|' + r.name"
          @click="select(r.name, c.source)"
          :aria-label="shortName(r.name) + ' · ' + sourceName[c.source] + ' ' + c.rows.length + ' 条参与'"
          :class="{ absent: !c.rows.length, active: s.state.source === c.source }"
        >
          {{ c.rows.length || '—' }}
        </button>
      </div>
      <button
        class="chart"
        @click="select(r.name, 'journalist')"
        :aria-label="
          '记者版 ' +
          r.name +
          ' 旅游 ' +
          signed(r.result.tourism.mean) +
          '，渔业 ' +
          signed(r.result.fishing.mean)
        "
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            v-for="v in [-1, -0.5, 0, 0.5, 1]"
            :key="v"
            :x1="at(v)"
            :x2="at(v)"
            y1="0"
            y2="100"
            stroke="var(--book-hair)"
            :stroke-dasharray="v ? '2 4' : ''"
          />
          <g v-for="a in r.arcs" :key="a.side" :class="a.side">
            <path
              v-for="m of a.marks"
              :key="m.id"
              :d="m.path"
              stroke="currentColor"
              fill="none"
              opacity=".36"
              :data-rating="m.id"
            />
          </g>
        </svg>
        <i
          v-if="r.arcs.length === 2"
          class="stem"
          :style="{
            left: Math.min(...r.arcs.map((x) => x.mid)) + '%',
            width: Math.abs(r.arcs[0].mid - r.arcs[1].mid) + '%',
          }"
        />
        <span v-for="a in r.arcs" :key="'values' + a.side" :class="a.side">
          <i
            v-for="v in a.marks"
            :key="v.id"
            class="unit-dot"
            :style="{ left: v.px + '%', top: v.py + '%' }"
            :title="v.id + ' · ' + signed(v.score, 2)"
          ></i>
        </span>
        <span
          class="mean"
          :class="[a.side, { separate: r.close }]"
          v-for="a in r.arcs"
          :key="a.side"
          :style="{ left: a.mid + '%' }"
          ><i /><b>{{ signed(a.mean, 2) }}</b></span
        >
        <span v-if="!r.arcs.length" class="story-note">没有有效评分</span>
      </button>
      <strong class="gap" :class="classify(r.result.gap)">{{
        r.result.gap === null
          ? r.arcs.length
            ? r.arcs[0].side === 'tourism'
              ? '缺渔业'
              : '缺旅游'
            : '不可比'
          : signed(r.result.gap)
      }}</strong>
      <button
        class="follow"
        :disabled="!r.total"
        :class="{ absent: !r.seen }"
        :data-person-action="r.name"
        @click="examine(r)"
      >
        {{ !r.total ? '无记录' : r.seen ? '查记录 ↘' : '补 ' + r.total + ' 条 ↘' }}
      </button>
    </div>
    <p class="story-note">
      每条细线连接一条有效评分和该行业均值。单边均分在配对前显示，缺一侧不算分差。{{
        sourceName[s.state.source]
      }}<template v-if="missing.length"
        >未收录 {{ missing.map((x) => shortName(x.name)).join('、') }} 的参与。</template
      ><template v-else>已覆盖当前有记录的全部委员。</template>
    </p>
  </div>
</template>
<style scoped>
.members-study {
  margin: 10px 0 17px;
}
.member {
  display: grid;
  grid-template-columns: 90px minmax(164px, 17%) 1fr 114px 99px;
  align-items: center;
  gap: 16px;
  text-align: right;
  min-height: 64px;
}
.member.chosen {
  background: linear-gradient(90deg, transparent, var(--ghost) 15%, var(--ghost) 80%, transparent);
}
.member.chosen .who,
.member.marked .who {
  color: var(--book-action);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.member.lines {
  min-height: 34px;
}
.member > *:first-child {
  text-align: left;
}
.who {
  justify-content: flex-start;
  font: 600 clamp(16px, 1.4vw, 24px) var(--book-title);
}
.memberships {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  text-align: center;
}
.memberships button {
  height: 40px;
  font: 500 14px var(--book-mono);
}
.memberships .absent {
  color: var(--book-hair);
}
.memberships .active {
  font-weight: 700;
  color: var(--book-action);
}
.ruler {
  position: relative;
}
.ruler i {
  position: absolute;
  transform: translate(-50%, -50%);
  font: 12px var(--book-mono);
}
.legend {
  display: flex;
  gap: 20px;
  font-size: 12px;
}
.chart {
  position: relative;
  height: 64px;
  width: 100%;
  display: grid;
  place-items: center;
}
.chart svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.chart svg * {
  vector-effect: non-scaling-stroke;
  stroke-width: 1px;
}
.stem {
  position: absolute;
  height: 1.7px;
  background: var(--book-ink);
  top: 50%;
}
.mean {
  position: absolute;
  top: 50%;
  width: 0;
  height: 0;
}
.mean i {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 12px;
  height: 12px;
  background: currentColor;
  box-shadow: 0 0 0 1.5px var(--book-bg);
}
.mean.tourism i {
  border-radius: 50%;
}
.mean.fishing i {
  width: 10px;
  height: 10px;
  transform: translate(-50%, -50%) rotate(45deg);
}
.unit-dot {
  position: absolute;
  width: 3.5px;
  height: 3.5px;
  background: currentColor;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  opacity: 0.7;
}
.mean.separate.tourism i {
  top: -5.5px;
}
.mean.separate.fishing i {
  top: 5.5px;
}
.mean.separate.tourism b {
  top: -21px;
}
.mean.separate.fishing b {
  top: 21px;
}
.mean b {
  position: absolute;
  transform: translate(-50%, -50%);
  font: 600 12px var(--book-mono);
  top: -18px;
  white-space: nowrap;
  background: var(--book-bg);
  padding: 1px 3px;
}
.mean.fishing b {
  top: 18px;
}
.gap {
  font:
    600 clamp(17px, 1.7vw, 25px) Georgia,
    serif;
}
.gap.na {
  font: 13px system-ui;
}
.follow {
  justify-content: flex-end;
  color: var(--book-muted);
  font-size: 13px;
}
.follow.absent {
  color: var(--book-action);
}
.member button:hover {
  color: var(--book-action);
  text-decoration: underline;
}
@media (max-width: 1000px) {
  .member {
    grid-template-columns: 70px 142px 1fr 84px 72px;
    gap: 9px;
  }
}
@media (max-width: 760px) {
  .member {
    grid-template-columns: 76px 1fr 74px;
    gap: 4px;
    min-height: 0;
    margin: 9px 0;
  }
  .member .chart,
  .member .ruler {
    grid-column: 1/3;
    grid-row: 2;
    margin-inline: 10px;
    width: calc(100% - 20px);
  }
  .member .follow,
  .lines > span:last-child {
    grid-column: 3;
    grid-row: 2;
  }
  .member .gap,
  .lines > span:nth-child(4) {
    grid-column: 3;
    grid-row: 1;
  }
  .member.lines {
    min-height: 50px;
    row-gap: 10px;
    margin-bottom: 0;
  }
  .member:not(.lines) {
    border-bottom: 1px solid var(--muteline);
  }
  .memberships button {
    height: 30px;
  }
  .memberships {
    font-size: 11px;
  }
  .mean b {
    font-size: 11px;
  }
  .ruler i {
    font-size: 10px;
  }
  .chart {
    height: 62px;
  }
  .legend {
    margin-top: 2px;
  }
}
</style>
