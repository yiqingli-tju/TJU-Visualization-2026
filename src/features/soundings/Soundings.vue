<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  ArrowDown,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  MapPinned,
  Search,
  X,
  MoveLeft,
} from '@lucide/vue'
import { getEvidence, getVisits, visible } from '../../shared/data'
import { sourceName, roleName } from '../../shared/labels'
import { useDesk } from './useDesk'
import { stamp, clock, materials, materialTitle, type Passage } from './model'
import Voyage from './Voyage.vue'
import Hearing from './Hearing.vue'
import Crew from './Crew.vue'
import type { Material } from './model'
import './live.css'
import './continuity.css'
import './voyage.css'
import './desk.css'

const props = defineProps<{ night: boolean; detailOpen?: boolean }>()
const emit = defineEmits<{ jump: [id: string]; atlas: []; filter: []; roster: [] }>()
const {
  store,
  state,
  scope,
  people,
  log,
  name,
  pinnedName,
  peek,
  tripPreview,
  voices,
  speaking,
  cursor,
  constrained,
  exact,
  select,
  step,
  showLog,
  read,
  navigateVisit,
  commitTrip,
} = useDesk()
const layer = ref(0)
const held = ref<Material>()
const overSource = ref<Material>()
const swapPreview = ref<{ gap: number | null; label: string }>()
function pin(name: string) {
  peek.value = undefined
  showLog(name)
}
type Sheet = 'people' | 'trips' | 'evidence'
const overlay = ref<HTMLElement>()
const sheet = ref<Sheet>()
const find = ref('')
const input = ref<HTMLInputElement>()
const detailId = ref<string>()
const anchor = computed(() => cursor.value?.journey.points.find((p) => p.visit_id === detailId.value))
const otherRecords = computed(() => {
  const v = anchor.value
  if (!v) return []
  return materials
    .filter((s) => v.presence[s] === 'node')
    .map((s) => ({
      source: materialTitle[s],
      rows: getVisits({ source: s, places: [v.place_id] }).sort((a, b) => a.time.localeCompare(b.time)),
    }))
})
const same = computed(() => (anchor.value ? (log.value?.sites.get(anchor.value.place_id) ?? []) : []))
const countDay = computed(() => log.value?.days.filter((d) => d.visits.length).length ?? 0)
const names = { people: '选择委员', trips: '查找行程', evidence: '核对到访记录' }
const filtered = computed(() => {
  const value = find.value.toLowerCase().trim()
  const trips = log.value?.trips ?? []
  if (!value) return trips
  return trips.filter((t) =>
    [
      t.id,
      t.start.slice(0, 16),
      stamp(t.start),
      ...t.points.flatMap((p) => [p.place_id, p.site, p.time]),
    ].some((f) => f.toLowerCase().includes(value)),
  )
})
const missingTrip = computed(
  () => cursor.value && !getEvidence('trip', cursor.value.journey.id, scope.value.source),
)
const restrictions = computed(() => {
  const q = scope.value
  const f = state.value.filters
  return [
    f.members.length ? f.members.length + ' 位委员' : '',
    f.from ? '从 ' + f.from : '',
    f.to ? '至 ' + f.to : '',
    f.place ? getEvidence('place', f.place)?.name : '',
    q.tripIds ? '已锁定 ' + q.tripIds.length + ' 趟' : '',
    q.missingFrom ? '仅看' + sourceName[q.missingFrom] + '缺失行程' : '',
  ]
    .filter(Boolean)
    .join(' · ')
})
function open(which: Sheet, id?: string) {
  find.value = ''
  detailId.value = id
  sheet.value = which
  if (!props.detailOpen) emit('jump', 'site')
  nextTick(() => {
    const el = overlay.value!
    if (sheet.value !== which || !el) return
    el.closest('.dock-paper')?.scrollTo({ top: 0 })
    if (which === 'trips') input.value?.focus({ preventScroll: true })
  })
}
function returnToVisit(v: Parameters<typeof navigateVisit>[0]) {
  navigateVisit(v)
  close()
}
function close() {
  emit('jump', 'desk')
}
function jump(id: string) {
  emit('jump', id)
}
function goTo(t: Passage) {
  select(t, t.moments[0])
  close()
}
function openAtlas() {
  commitTrip(missingTrip.value ? { source: 'journalist', missing: false } : {})
  emit('atlas')
}
function original() {
  // The label specifies which material will be opened. Do not silently drop source filters on a hover.
  commitTrip({ source: 'journalist', missing: false })
  jump('evidence-room')
}
function person(n: string) {
  pin(n)
  close()
}
</script>
<template>
  <section id="desk" class="soundings" aria-label="行程和表态联动工作台" :data-desk-person="name">
    <h1 class="sr-desk">Oceanus 委员会调查工作台</h1>
    <div class="desk-limit" v-if="restrictions || state.timeBrush">
      <button v-if="restrictions" @click="emit('filter')">{{ restrictions }}</button>
      <button v-if="state.lock" @click="store.toggleLock()">解除行程锁定 <X /></button>
      <button v-if="state.missing" @click="store.change('退出补证', { missing: false })">
        退出补证 <X />
      </button>
      <button v-if="state.timeBrush" @click="store.brushTime(null)">
        刷选 {{ store.selection.brushed }} 条到访 <X />
      </button>
    </div>
    <div class="main-field">
      <Voyage
        v-if="cursor && log"
        :trip="cursor.journey"
        :log="log"
        :index="cursor.index"
        :constrained="constrained"
        :night="night"
        :compare="overSource"
        @inspect="(s) => (held = s)"
        @layer="(n) => (layer = n)"
        @step="step"
        @preview="(p) => (tripPreview = p)"
        @select="select"
        @browse="open('trips')"
        @evidence="(id) => open('evidence', id)"
      >
        <template #identity>
          <button class="desk-name" title="切换委员" aria-label="选择委员" @click="open('people')">
            {{ name }} <ChevronDown />
          </button>
        </template>
      </Voyage>
      <div v-else class="no-log">
        <b>{{ name }}</b
        >当前范围没有到访 <button @click="emit('filter')">调整筛选</button>
      </div>
      <Hearing
        :person="name"
        :rows="voices"
        :current="speaking"
        :held="held"
        :layer="cursor ? layer : 0"
        :trial="swapPreview ? swapPreview.gap : store.simulation?.after.gap"
        :trial-label="swapPreview?.label"
        @inspect="(s) => (overSource = s)"
        @read="read"
        @jump="(id) => emit('jump', id)"
      />
    </div>
    <Crew
      :person="name"
      :pinned="pinnedName"
      :people="people"
      :day="cursor?.moment.day"
      :inspect="held ?? overSource"
      @hover="(n) => (peek = n)"
      @preview="(p) => (tripPreview = p)"
      @swap="(s) => (swapPreview = s)"
      @person="pin"
      @select="select"
      @jump="(id) => emit('jump', id)"
    />
    <div class="desk-bottom">
      <div class="desk-notes">
        <span>引线对应时刻，非行驶路线</span
        ><button data-pull="origin" aria-label="细查材料来源" @click="emit('jump', 'origin')">
          ● 收录　○ 仅有地点　× 无此地点 <ArrowUpRight />
        </button>
      </div>
      <div class="desk-beyond">
        <button data-pull="traces-room" class="activity-link" @click="emit('jump', 'traces-room')">
          参与对比 <ArrowUpRight />
        </button>
        <button data-pull="alignment-room" class="expand-related" @click="emit('jump', 'alignment-room')">
          对齐事件 <ArrowUpRight />
        </button>
        <button v-if="cursor" data-desk-proof @click="open('evidence')">
          核对本趟 {{ cursor.journey.points.length }} 条到访 <ChevronRight />
        </button>
        <button v-if="cursor" aria-label="在全岛图谱定位本趟行程" @click="openAtlas">
          <MapPinned />{{ missingTrip ? '去记者版海图' : '全岛图谱' }}
        </button>
        <button data-pull="rules-room" @click="emit('jump', 'rules-room')">检验计权 <ArrowUpRight /></button>
      </div>
    </div>
    <Teleport defer to="#local-proof">
      <section ref="overlay" class="log-sheet" :aria-label="sheet && names[sheet]">
        <article v-if="sheet">
          <header>
            <div>
              <button class="desk-back" v-if="anchor && sheet === 'evidence'" @click="open('evidence')">
                <MoveLeft /> 本趟全部到访
              </button>
              <div class="log-id" v-else>
                {{
                  sheet === 'people'
                    ? 'O C E A N U S'
                    : name + '　／　' + (sheet === 'trips' ? '行程' : cursor?.journey.id)
                }}
              </div>
              <h2>{{ anchor?.site ?? names[sheet] }}</h2>
            </div>
            <button aria-label="收起工作台明细" class="sheet-close" @click="close"><X /></button>
          </header>
          <template v-if="sheet === 'people'">
            <p class="log-note">按日统计到访，每根短柱代表一天。人数和记录数跟随当前筛选。</p>
            <button
              v-for="p in people"
              :key="p.name"
              :data-pilot="p.name"
              :aria-pressed="name === p.name"
              class="log-person"
              @click="person(p.name)"
            >
              <span
                >{{ p.name }}<small>{{ roleName[getEvidence('member', p.name)!.role] }}</small></span
              >
              <svg v-if="p.log" viewBox="0 0 250 32" aria-hidden="true">
                <rect
                  v-for="(d, i) in p.log.days"
                  :key="d.date"
                  :x="2 * i"
                  :y="32 - d.visits.length * 2.25"
                  width="1.4"
                  :height="d.visits.length * 2.25"
                /></svg
              ><span v-else></span>
              <small
                >{{ p.log?.trips.length ?? 0 }} 趟 · {{ p.log?.points.length ?? 0 }} 次到访<br />{{
                  p.statements
                }}
                条表态</small
              >
            </button>
          </template>
          <template v-else-if="sheet === 'trips' && log">
            <label class="log-search"
              ><Search /><input
                ref="input"
                v-model="find"
                type="search"
                aria-label="查找行程、日期或地点"
                placeholder="输入行程编号、日期或地点"
                @keydown.enter="filtered[0] && goTo(filtered[0])"
            /></label>
            <p class="log-note">
              {{ log.trips.length }} 趟 · {{ countDay }} 个有记录的日期 · 匹配 {{ filtered.length }} 趟
            </p>
            <button
              v-for="t in filtered"
              :key="t.id"
              :data-passage="t.id"
              class="trip-result"
              :aria-pressed="t.id === cursor?.journey.id"
              @click="goTo(t)"
            >
              <span
                >{{ stamp(t.start) }}　{{ clock(t.start) }}<small>{{ t.id }}</small></span
              >
              <span>{{ t.points.map((p) => p.site).join('、') }}</span>
              <small>{{ t.points.length }} 条</small>
            </button>
            <p v-if="!filtered.length">没有匹配的行程。<button @click="find = ''">清除查找词</button></p>
          </template>
          <template v-else-if="sheet === 'evidence' && cursor && log">
            <template v-if="anchor">
              <p class="log-note">
                地点 ID {{ anchor.place_id }}　{{
                  getEvidence('place', anchor.place_id)?.name_source === 'generated'
                    ? '显示名由功能区和 ID 组成'
                    : '地点名称来自赛题'
                }}<br />
                {{ anchor.lon.toFixed(5) }}°, {{ anchor.lat.toFixed(5) }}°　·　{{ anchor.visit_id }}
              </p>
              <section v-for="s in otherRecords" :key="s.source" class="other-sources">
                <h3>○ {{ s.source }} 有这个地点，未收录这次到访</h3>
                <p class="log-note">该来源全库关联 {{ s.rows.length }} 次到访，单独列出供核对。</p>
                <div v-for="p in s.rows" :key="p.visit_id" class="other-hit">
                  <span>{{ p.person_id }}</span
                  ><small>{{ stamp(p.time) }}　{{ clock(p.time) }}</small
                  ><code>{{ p.visit_id }}</code>
                </div>
              </section>
              <h3>{{ name }} · {{ constrained ? '范围内' : '全期' }}同地 {{ same.length }} 条</h3>
              <button
                v-for="v in same"
                :key="v.visit_id"
                class="other-hit"
                :aria-pressed="v.visit_id === anchor.visit_id"
                @click="returnToVisit(v)"
              >
                <span>{{ stamp(v.time) }}　{{ clock(v.time) }}</span
                ><small>{{
                  materials
                    .filter((s) => visible(v, s))
                    .map((s) => materialTitle[s])
                    .join('、')
                }}</small
                ><code>{{ v.visit_id }}</code>
              </button>
            </template>
            <template v-else>
              <p class="log-note">
                {{ cursor.journey.start.slice(0, 10) }}　·　同刻记录并列，无法判断先后和停留时长。<br />到访
                ID 依次由行程、地点和边键组成。点地名可查同地记录。
              </p>
              <div class="proof-head">
                <span>到访时刻</span><span>地点和原始 ID</span
                ><span v-for="s in materials" :key="s">{{ materialTitle[s] }}</span>
              </div>
              <div
                v-for="p in cursor.journey.points"
                :key="p.visit_id"
                :data-proof-id="p.visit_id"
                class="proof-hit"
                :class="{ current: cursor.moment.time === p.time }"
              >
                <button @click="returnToVisit(p)">{{ stamp(p.time) }}　{{ clock(p.time) }}</button>
                <button @click="open('evidence', p.visit_id)">
                  {{ p.site }} <ChevronRight /><code>{{ p.visit_id }}</code
                  ><small v-if="p.year_fixed">原始时间 {{ p.time_raw }}</small>
                </button>
                <span
                  v-for="s in materials"
                  :key="s"
                  :aria-label="
                    materialTitle[s] +
                    ' ' +
                    { edge: '收录到访', node: '仅有地点', absent: '无此地点' }[p.presence[s]]
                  "
                  >{{ { edge: '●', node: '○', absent: '×' }[p.presence[s]] }}</span
                >
              </div>
              <p class="log-note">● 收录到访　○ 仅有地点　× 无此地点</p>
              <div class="desk-beyond">
                <button @click="original">查记者版原始记录 <ArrowDown /></button>
                <button @click="openAtlas">
                  在{{ missingTrip ? '记者版' : '' }}海图定位 <ArrowUpRight />
                </button>
              </div>
            </template>
          </template>
        </article>
      </section>
    </Teleport>
  </section>
</template>
