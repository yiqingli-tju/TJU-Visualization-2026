<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Play, Pause } from '@lucide/vue'
import { useEvidenceMotion } from './evidenceMotion'
import { ArrowUpRight, ChevronLeft, ChevronRight, Undo2 } from '@lucide/vue'
import { db, visible } from '../../shared/data'
import { useInvestigation } from '../../shared/store'
import type { Stance } from '../../shared/types'
import { signed, topicName, sectorName, shortName } from '../../shared/labels'
import { materialGaps, materialTitle, type Material } from './model'
import { lerp } from './geometry'

const props = defineProps<{
  person: string
  rows: Stance[]
  current?: Stance
  layer: number
  held?: Material
  trial?: number | null
  trialLabel?: string
}>()
const emit = defineEmits<{ read: [r: Stance]; jump: [id: string]; inspect: [s?: Material] }>()
const store = useInvestigation()
const hover = ref<Stance>()
const followStep = ref(false)
const sources = computed(() => materialGaps(store.query, store.options, props.person))
const base = ref<'TROUT' | 'FILAH'>('TROUT')
const preview = ref<Material>()
const isolated = computed(() => props.held ?? preview.value)
const probe = ref<number>()
const key = computed(() =>
  [
    props.person,
    base.value,
    store.state.filters.topic,
    store.state.filters.meeting,
    store.state.filters.members.join('|'),
  ].join('/'),
)

const experiment = computed(() => sources.value.find((r) => r.source === base.value)!)
const {
  count: restoredCount,
  ratio,
  step,
  added,
  data: curve,
  length: available,
  playing,
  scrubbing,
  seek,
  toggle,
  stop,
} = useEvidenceMotion(experiment, key)
const restored = computed(() => restoredCount.value > 0)
const chosen = computed(
  () => hover.value ?? (followStep.value && restored.value ? step.value.edge : undefined) ?? props.current,
)
function scrub(event: Event) {
  followStep.value = true
  seek((event.currentTarget as HTMLInputElement).valueAsNumber)
}
function play() {
  followStep.value = true
  toggle()
}
function startScrub() {
  stop()
  scrubbing.value = true
}
watch(
  () => props.current?.stance_id,
  () => {
    if (!scrubbing.value && !playing.value) followStep.value = false
  },
)
const scored = computed(() => new Set(step.value.ids))

watch(
  () => props.person,
  () => {
    hover.value = undefined
    base.value = props.rows.some((r) => !r.in_TROUT) ? 'TROUT' : 'FILAH'
  },
  { immediate: true },
)
store.$onAction(({ name, after }) => {
  if (['restore', 'reset', 'rewind'].includes(name))
    after(() => {
      followStep.value = false
      hover.value = undefined
    })
})
const groups = computed(() => {
  let x = 0
  const bins = db.meetings.map((m) => {
    const list = props.rows.filter((r) => r.meeting_no === m.meeting_no)
    const span = 1.2 + list.length
    const mid = x + span / 2
    x += span
    return { no: m.meeting_no, list, mid }
  })
  return bins.map((m) => ({
    no: m.no,
    x: (m.mid / x) * 100,
    count: m.list.length,
    points: m.list.map((row, i) => ({ row, x: ((m.mid + i - (m.list.length - 1) / 2) / x) * 100 })),
  }))
})
const marks = computed(() => groups.value.flatMap((m) => m.points))
const selected = computed(() => marks.value.find((m) => m.row.stance_id === chosen.value?.stance_id))
const strip = (i: number) => 100 * (lerp(0.656, 0.535, props.layer) + i * lerp(0.068, 0.1285, props.layer))
const bend = (x: number) => ((4 * x) / 100) * (1 - x / 100) * lerp(2.2, 1.3, props.layer)
const height = (r: Stance) => strip(0) - (r.sentiment === null ? 4 : 13 + r.sentiment * 6.4)
const currentIndex = computed(() => props.rows.findIndex((r) => r.stance_id === props.current?.stance_id))
const span = computed(() =>
  Math.max(
    1,
    ...sources.value.flatMap((s) => [Math.abs(s.before.gap ?? 0), Math.abs(s.after.gap ?? 0)]),
    Math.abs(props.trial ?? 0),
  ),
)
const offset = (n: number) => 50 + (46 * n) / span.value
const count = (s: Material) => props.rows.filter((r) => visible(r, s)).length
function move(n: number) {
  const pos = chosen.value ? props.rows.indexOf(chosen.value) : currentIndex.value
  hover.value = undefined
  followStep.value = false
  stop()
  if (props.rows.length) emit('read', props.rows[(pos + n + props.rows.length) % props.rows.length])
}
function inspect(s?: Material) {
  preview.value = s
  emit('inspect', s)
}
function take(s: Material) {
  if (s !== 'journalist') base.value = s
  else seek(0)
}
let pointer: number | undefined
function seekSpeech(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  probe.value = Math.max(0, Math.min(100, (100 * (e.clientX - r.left)) / r.width))
  const x = probe.value
  if (marks.value.length)
    hover.value = marks.value.reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b)).row
}
function beginSpeech(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary || !marks.value.length) return
  pointer = e.pointerId
  stop()
  ;(e.currentTarget as HTMLElement).setPointerCapture(pointer)
  seekSpeech(e)
}
function endSpeech(e: PointerEvent) {
  if (pointer !== e.pointerId) return
  const row = hover.value
  pointer = undefined
  probe.value = undefined
  if (e.type === 'pointerup' && row) {
    followStep.value = false
    emit('read', row)
  }
  hover.value = undefined
}
function trace(id: string) {
  const r = chosen.value
  if (!r) return
  store.change('核对 ' + r.participant + ' 的原话', {
    source: 'journalist',
    tab: 'stance',
    missing: false,
    focus: r.participant,
    recordId: r.stance_id,
    search: '',
    highlight: [{ kind: 'stance', id: r.stance_id }],
  })
  emit('jump', id)
}
function full() {
  const v = experiment.value
  store.change('优先补回 ' + props.person, {
    source: base.value,
    missing: !!v.absent.length,
    tab: 'stance',
    focus: props.person,
    recordId: v.absent[0]?.stance_id ?? null,
    search: '',
    restoration: { source: base.value, order: [props.person] },
    restoreChart: 'waterfall',
    highlight: v.absent.map((r) => ({ kind: 'stance', id: r.stance_id })),
  })
  emit('jump', 'restore-room')
}
</script>
<template>
  <section class="reason-field" :class="{ dense: layer > 0.5 }" aria-label="同人表态、来源与分差">
    <div class="balance">
      <div class="compare-cap">
        <button data-pull="scores-room" title="拖出分差细查" @click="emit('jump', 'scores-room')">
          总体分差 <ArrowUpRight />
        </button>
        <small v-if="restored || trial != null" class="live-key"
          >● 原值　<span v-if="restored">◉ 试补　</span
          ><span v-if="trial != null">◆ {{ trialLabel || '模拟' }} {{ signed(trial) }}</span></small
        ><small v-else>渔业较高　←　0　→　旅游较高</small>
      </div>
      <button
        v-for="s in sources"
        :key="s.source"
        class="gap-line"
        :class="{ chosen: base === s.source, muted: isolated && isolated !== s.source }"
        :data-gap-source="s.source"
        :aria-label="'总体分差 ' + materialTitle[s.source] + ' ' + signed(s.before.gap)"
        @pointerenter="inspect(s.source)"
        @pointerleave="inspect()"
        @focus="inspect(s.source)"
        @blur="inspect()"
        @click="take(s.source)"
      >
        <span>{{ materialTitle[s.source] }}</span>
        <span class="gap-beam">
          <template v-if="s.before.gap !== null">
            <i
              class="stem"
              :style="{
                left: Math.min(50, offset(s.before.gap)) + '%',
                width: Math.abs(offset(s.before.gap) - 50) + '%',
              }"
            />
            <i class="observed" :style="{ left: offset(s.before.gap) + '%' }" />
          </template>
          <i
            v-if="step.gap !== null && s.source === base"
            class="proposed"
            :class="{ show: restored }"
            :style="{ left: offset(step.gap) + '%' }"
          />
          <i
            v-if="s.source === 'TROUT' && trial != null"
            class="counterfactual"
            aria-label="换人模拟"
            :style="{ left: offset(trial) + '%' }"
          />
        </span>
        <b>{{ signed(s.before.gap) }}</b>
      </button>
      <div class="restore-strip" :data-restored="restoredCount" v-if="available">
        <button
          class="run-evidence"
          data-desk-trial
          :aria-label="playing ? '暂停补证' : restoredCount === available ? '逐条撤回' : '逐条补证'"
          @click="play"
        >
          <Pause v-if="playing" /><Undo2 v-else-if="restoredCount === available" /><Play v-else />
        </button>
        <div class="replay-track" :class="{ dragging: scrubbing }">
          <svg viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true">
            <path class="replay-zero" :d="'M0 ' + curve.zero + ' H100'" />
            <path class="replay-profile" :d="curve.curve" />
            <path
              class="replay-now"
              :d="curve.curve"
              :style="{ clipPath: 'inset(0 ' + (100 - ratio * 100) + '% 0 0)' }"
            />
            <line
              v-for="(m, i) in curve.marks"
              :key="i"
              :x1="m.x"
              :x2="m.x"
              y1="20"
              y2="22"
              :class="{ passed: i <= restoredCount }"
            />
          </svg>
          <i
            v-for="p in curve.crossings"
            :key="p"
            class="zero-cross"
            :data-flip-at="p"
            :style="{ left: (p * 100) / available + '%', top: (100 * curve.zero) / 22 + '%' }"
          ></i>
          <i class="replay-cursor" :style="{ left: 100 * ratio + '%' }"></i>
          <input
            type="range"
            min="0"
            :max="available"
            step="1"
            :value="restoredCount"
            :aria-label="'拖动补回 ' + person + ' 的表态'"
            :aria-valuetext="restoredCount + ' 条，分差 ' + signed(step.gap)"
            :title="
              '按会议序号排列，场内按 ID，反向拖动撤回。' +
              (curve.crossings.length ? '跨零发生在第 ' + curve.crossings.join('、') + ' 条。' : '')
            "
            @input="scrub"
            @pointerdown="startScrub"
            @pointerup="scrubbing = false"
            @pointercancel="scrubbing = false"
            @blur="scrubbing = false"
          />
        </div>
        <output class="trial-readout"
          ><span
            >{{ curve.crossings.includes(restoredCount) ? '跨零' : restoredCount ? '已补' : '拖动补回' }}
            {{ restoredCount }}/{{ available }}</span
          ><b>{{ signed(step.gap) }}</b></output
        >
      </div>
      <small v-else>{{ base }} 已收录所选表态</small>
    </div>
    <div
      class="quote-field"
      :class="{ unseen: chosen && isolated && !visible(chosen, isolated) }"
      :style="{ top: lerp(23.5, 22, layer) + '%', height: lerp(18.5, 10.7, layer) + '%' }"
    >
      <div v-if="chosen" class="quote-meta">
        <span>{{ shortName(person) }}　{{ topicName[chosen.topic_id] }} · 第 {{ chosen.meeting_no }} 场</span>
        <span
          >{{ sectorName[chosen.sector] }}
          {{ chosen.sentiment === null ? '缺分' : signed(chosen.sentiment, 2) }}</span
        >
        <button aria-label="上一条表态" @click="move(-1)"><ChevronLeft /></button>
        <button aria-label="下一条表态" @click="move(1)"><ChevronRight /></button>
      </div>
      <button
        v-if="chosen"
        class="quote-text"
        :class="{ long: (chosen.reason?.length ?? 0) > 89 }"
        :title="chosen.reason ?? '在原始记录中核对这条表态'"
        @click="trace('evidence-room')"
      >
        {{
          isolated && !visible(chosen, isolated)
            ? materialTitle[isolated] + ' 未收录这条表态'
            : (chosen.reason ?? '未记录理由')
        }}
      </button>
      <p v-else>{{ person }} 在所选范围内没有表态</p>
    </div>
    <div
      class="speech-plot"
      :class="{ scrubbing: probe !== undefined }"
      @pointerdown="beginSpeech"
      @pointermove="seekSpeech"
      @pointerup="endSpeech"
      @lostpointercapture="endSpeech"
      @pointercancel="endSpeech"
      @pointerleave="pointer === undefined && (hover = undefined)"
      @keydown.left.prevent="move(-1)"
      @keydown.right.prevent="move(1)"
    >
      <div class="scrub-surface" :style="{ top: strip(0) - 22 + '%' }" aria-hidden="true"></div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path
          v-for="(s, i) in sources"
          :key="s.source"
          :opacity="isolated && isolated !== s.source ? 0.1 : 0.52"
          :d="'M-24,' + strip(i) + ' H0 Q50,' + (strip(i) - 2 * bend(50)) + ' 100,' + strip(i)"
        />
        <path :d="'M0 ' + (strip(0) - 13) + ' H100'" class="ref-line" />
        <path
          v-for="m in marks"
          :key="m.row.stance_id"
          :d="m.row.sentiment === null ? undefined : 'M' + m.x + ',' + (strip(0) - 13) + ' V' + height(m.row)"
          :opacity="isolated && !visible(m.row, isolated) ? 0.09 : 0.67"
        />
        <path v-if="probe !== undefined" class="drag-stem" :d="'M' + probe + ',' + (strip(0) - 22) + 'V85'" />
        <path
          v-if="selected"
          class="active-stem"
          :d="'M' + selected.x + ',' + height(selected.row) + ' V' + (strip(2) - bend(selected.x))"
        />
      </svg>
      <button
        v-for="p in marks"
        :key="p.row.stance_id"
        class="voice-key"
        :data-statement-id="p.row.stance_id"
        :aria-pressed="current === p.row"
        :aria-label="'第 ' + p.row.meeting_no + ' 场 ' + (p.row.reason ?? p.row.item_id)"
        :class="{ hot: chosen === p.row }"
        :style="{ left: p.x + '%', width: Math.min(5, 100 / (rows.length + 20)) + '%', height: '100%' }"
        @pointerenter="pointer === undefined && (hover = p.row)"
        @pointerleave="pointer === undefined && (hover = undefined)"
        @click="!$event.detail && emit('read', p.row)"
      >
        <i
          class="sentiment"
          :class="{ void: p.row.sentiment === null, dim: isolated && !visible(p.row, isolated) }"
          :style="{ top: height(p.row) + '%' }"
        />
        <i
          v-for="(s, j) in sources"
          :key="s.source"
          :class="{
            void: !visible(p.row, s.source),
            dim: isolated && isolated !== s.source,
            added: !isolated && restored && s.source === base && added.has(p.row.stance_id),
            counts: scored.has(p.row.stance_id),
          }"
          :style="{ top: strip(j) - bend(p.x) + '%' }"
        />
      </button>
      <span
        class="voice-y"
        v-for="(label, i) in ['+1', '0', '−1']"
        :key="i"
        :style="{ top: strip(0) - 19.4 + i * 6.4 + '%' }"
        >{{ label }}</span
      >
      <span
        v-for="g in groups"
        :key="g.no"
        class="meeting-no"
        :class="{ hot: chosen?.meeting_no === g.no, none: !g.count }"
        :style="{ left: g.x + '%' }"
        >{{ g.no }}</span
      >
    </div>
    <span
      class="speech-tally"
      v-for="(s, j) in sources"
      :key="s.source"
      :style="{ top: strip(j) + '%' }"
      :class="{ dim: isolated && isolated !== s.source }"
      >{{ restored && !isolated && s.source === base ? '+' + restoredCount : count(s.source)
      }}<small> 条</small></span
    >
    <div class="speech-caption">
      <span>{{
        isolated
          ? materialTitle[isolated] + ' 收录 ' + count(isolated) + ' / ' + rows.length + ' 条'
          : restored
            ? '试补 ' + restoredCount + ' 条 · ' + step.scored + ' 条计分'
            : '会议序号 · ' + rows.length + ' 条表态'
      }}</span>
      <button data-pull="restore-room" title="拖出逐组补证" class="replay-more" @click="full">
        补证顺序 <ArrowUpRight />
      </button>
      <button data-pull="voices-room" title="拖出理由网络" @click="trace('voices-room')" :disabled="!current">
        理由网络 <ArrowUpRight />
      </button>
    </div>
  </section>
</template>
