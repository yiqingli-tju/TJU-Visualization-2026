import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { z } from 'zod'
import { activity, multiverse, score, simulate } from './analytics'
import {
  db,
  getEvidence,
  getStances,
  hasOrganization,
  getTrips,
  getVisits,
  inScope,
  relatedRefs,
  selectableCount,
  selectableKinds,
} from './data'
import type { SelectableKind, SelectRef } from './data'
import type { Query, Source } from './types'
import { kindName, sourceName, sources, topicName } from './labels'

const schemaVersion = 'oceanus:d60817f:v2'
export const members = db.members.map((m) => m.person_id)
export const baseRoster = ['Seal', 'Ed Helpsford', 'Teddy Goldstein']
const id = z.string().min(1).max(512)
const member = id.refine((n) => members.includes(n))
const source = z.enum(['TROUT', 'FILAH', 'union', 'journalist'])
const selectRef = z
  .object({ kind: z.enum(selectableKinds), id })
  .refine((r) => !!getEvidence(r.kind, r.id), '高亮对象不存在')
const calendarDate = z.iso.date()
const stamp = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/)
  .refine((value) => calendarDate.safeParse(value.slice(0, 10)).success)
const refKey = (r: SelectRef) => r.kind + ':' + r.id
export const maxSnapshotBytes = 2_000_000
const filters = z
  .object({
    members: z
      .array(member)
      .max(6)
      .refine((a) => new Set(a).size === a.length),
    topic: z.string().refine((x) => !x || db.topics.some((t) => t.topic_id === x)),
    meeting: z.number().int().min(0).max(16),
    from: z.union([z.literal(''), calendarDate]),
    to: z.union([z.literal(''), calendarDate]),
    place: z.string().refine((x) => !x || db.places.some((p) => p.place_id === x)),
  })
  .refine((f) => !f.from || !f.to || f.to >= f.from)
export type Filters = z.infer<typeof filters>
export const emptyFilters = (): Filters => ({
  members: [],
  topic: '',
  meeting: 0,
  from: '',
  to: '',
  place: '',
})
const view = z
  .object({
    source,
    focus: member.nullable(),
    filters,
    lock: z
      .object({
        source,
        ids: z.array(id).min(1).max(db.trips.length),
      })
      .refine(
        (l) => new Set(l.ids).size === l.ids.length && l.ids.every((k) => !!getEvidence('trip', k, l.source)),
      )
      .nullable(),
    weighting: z.enum(['record', 'meeting']),
    excludeHousing: z.boolean(),
    seafood: z.enum(['exclude', 'both']),
    memberEqual: z.boolean(),
    roster: z
      .array(member)
      .length(3)
      .refine((a) => new Set(a).size === 3)
      .nullable(),
    // 高亮只标记对象，不改变样本和分母；与 filters 严格分开。
    highlight: z
      .array(selectRef)
      .max(selectableCount)
      .refine((a) => new Set(a.map(refKey)).size === a.length),
    timeBrush: z
      .tuple([stamp, stamp])
      .refine(([a, b]) => a <= b)
      .nullable(),
    tab: z.enum(['stance', 'trip']),
    actorEdge: id.refine(hasOrganization).optional(),
    alignmentLayout: z.enum(['matrix', 'week']).optional(),
    weekSubset: z.enum(['all', 'original', 'corrected']).optional(),
    weekDate: calendarDate.optional(),
    alignmentKind: z.enum(['stance', 'trip', 'visit']).optional(),
    scoreView: z.enum(['coverage', 'members']).optional(),
    restoreChart: z.enum(['curve', 'waterfall', 'orders', 'detail']).optional(),
    fragmentTest: z.enum(['omit', 'only']).optional(),
    fragmentBy: z.enum(['topic', 'meeting', 'record']).optional(),
    profileBase: z.enum(['TROUT', 'FILAH']).optional(),
    activityMode: z.enum(['counts', 'time']),
    // 可选，旧版 v2 快照沿用默认补证顺序。只记录分析者选的顺序，不改真实样本。
    restoration: z
      .object({
        source: z.enum(['TROUT', 'FILAH', 'union']),
        order: z
          .array(member)
          .max(6)
          .refine((xs) => xs.length === new Set(xs).size),
      })
      .optional(),
    missing: z.boolean(),
    search: z.string().max(120),
    recordId: id.nullable(),
  })
  .refine((s) => !s.focus || !s.filters.members.length || s.filters.members.includes(s.focus))
  .refine((s) => !s.recordId || !!getEvidence(s.tab, s.recordId))
  .refine((s) => !s.missing || s.source !== 'journalist')
export type View = z.infer<typeof view>
export type Mark = 'direct' | 'related'
export const initialView = (): View => ({
  source: 'journalist',
  focus: null,
  filters: emptyFilters(),
  lock: null,
  weighting: 'record',
  excludeHousing: false,
  seafood: 'exclude',
  memberEqual: false,
  roster: null,
  highlight: [],
  timeBrush: null,
  tab: 'stance',
  activityMode: 'counts',
  restoration: undefined,
  profileBase: undefined,
  restoreChart: 'waterfall',
  fragmentTest: undefined,
  fragmentBy: undefined,
  scoreView: 'coverage',
  actorEdge: undefined,
  alignmentLayout: undefined,
  weekSubset: undefined,
  weekDate: undefined,
  alignmentKind: undefined,
  missing: false,
  search: '',
  recordId: null,
})
const entry = z.object({ label: id, state: view })
const snapshot = z.object({
  version: z.literal(schemaVersion),
  name: id,
  createdAt: z.number().int().nonnegative().max(8640000000000000),
  steps: z.array(entry).min(1).max(100),
})
export type Snapshot = z.infer<typeof snapshot>
const storageKey = schemaVersion + ':snapshots'

// 小快照保留可读的 v2 JSON。大快照只存一次对象表，各步分别保存对应下标，顺序不变。
export function packSnapshot(s: Snapshot) {
  if (new Blob([JSON.stringify(s)]).size <= maxSnapshotBytes) return s
  const highlightRefs: SelectRef[] = []
  const indices = new Map<string, number>()
  function indexOf(ref: SelectRef) {
    const key = refKey(ref)
    if (!indices.has(key)) indices.set(key, highlightRefs.push(ref) - 1)
    return indices.get(key)!
  }
  const steps = s.steps.map(({ label, state }) => ({
    label,
    state: { ...state, highlight: state.highlight.map(indexOf) },
  }))
  return { ...s, steps, highlightRefs }
}

const compact = z.object({
  highlightRefs: z.array(selectRef).min(1).max(selectableCount),
  steps: z
    .array(
      z.object({
        label: id,
        state: z.looseObject({ highlight: z.array(z.int().nonnegative()).max(selectableCount) }),
      }),
    )
    .min(1)
    .max(100),
})

// v1 快照（e4e07ae）没有口径开关和高亮字段。导入或读取本地快照时补上默认值，再按当前版本校验。
const legacyVersion = 'oceanus:d60817f:v1'
const addedInV2 = { seafood: 'exclude', memberEqual: false, highlight: [], timeBrush: null }
export function upgradeSnapshot(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !('version' in raw)) return raw
  if (raw.version === schemaVersion && 'highlightRefs' in raw) {
    const packed = compact.safeParse(raw)
    if (!packed.success) return null
    const { steps, highlightRefs } = packed.data
    return {
      ...raw,
      steps: steps.map(({ label, state }) => ({
        label,
        state: { ...state, highlight: state.highlight.map((i) => highlightRefs[i]) },
      })),
    }
  }
  if (raw.version !== legacyVersion) return raw
  const steps = (raw as { steps?: unknown }).steps
  return {
    ...raw,
    version: schemaVersion,
    steps: Array.isArray(steps)
      ? steps.map((step) =>
          step && typeof step === 'object' && 'state' in step
            ? { ...step, state: { ...addedInV2, ...(step as { state: object }).state } }
            : step,
        )
      : steps,
  }
}
function readSaved(): Snapshot[] {
  const read = (key: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]')
    } catch {
      return []
    }
  }
  // 旧版 v2 数组可能已混入 v1 副本。首次成功写入后以新列表为准，空列表也不再回读 v1。
  const current = read(storageKey)
  const migrated = z.object({ snapshots: z.array(z.unknown()) }).safeParse(current)
  const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const rows = migrated.success
    ? migrated.data.snapshots
    : [...asList(current), ...asList(read(legacyVersion + ':snapshots'))]
  const unique = new Map<string, Snapshot>()
  for (const raw of rows) {
    const parsed = snapshot.safeParse(upgradeSnapshot(raw))
    if (!parsed.success) continue
    unique.set(JSON.stringify(parsed.data), parsed.data)
    if (unique.size === 12) break
  }
  return [...unique.values()]
}

export function makeQuery(s: View, selectedSource = s.source): Query {
  const f = s.filters
  return {
    source: selectedSource,
    members: f.members.length ? f.members : undefined,
    meetings: f.meeting ? [f.meeting] : undefined,
    topics: f.topic ? [f.topic] : undefined,
    places: f.place ? [f.place] : undefined,
    tripIds: s.lock?.ids,
    dateRange: f.from || f.to ? [f.from || '0001-01-01', f.to || '9999-12-31'] : undefined,
  }
}

function evidenceScope(s: View): Query {
  const q = makeQuery(s)
  return s.missing ? { ...q, source: 'journalist', missingFrom: s.source } : q
}

function evidenceQuery(s: View): Query {
  const q = evidenceScope(s)
  return s.focus ? { ...q, members: [s.focus] } : q
}

function recordList(s: View) {
  const q = evidenceQuery(s)
  const search = s.search.toLowerCase().trim()
  const match = (fields: (string | number | null)[]) =>
    !search || fields.join(' ').toLowerCase().includes(search)
  if (s.tab === 'trip') {
    return getTrips(q)
      .filter((t) => match([t.trip_id, t.person_id, t.date]))
      .map((t) => ({ kind: 'trip' as const, id: t.trip_id, person: t.person_id, row: t }))
  }
  return getStances(q)
    .filter((r) =>
      match([r.stance_id, r.participant, r.topic_id, topicName[r.topic_id], r.reason, r.meeting_no]),
    )
    .sort((a, b) => a.meeting_no - b.meeting_no)
    .map((r) => ({ kind: 'stance' as const, id: r.stance_id, person: r.participant, row: r }))
}

// 切换来源时按 ID 保留证据。若证据已不可见，清掉旧 ID 并明确提示用户。
function reconcile(s: View) {
  if (s.recordId === null) return false
  const rows = recordList(s)
  if (rows.some((r) => r.id === s.recordId)) return false
  s.recordId = rows[0]?.id ?? null
  return true
}

/** 每次操作产生一个完整、可撤回的选择状态。只保存参数和 ID，不复制清洗表。 */
export const useInvestigation = defineStore('investigation', () => {
  const steps = shallowRef([{ label: '打开记者版', state: initialView() }])
  const saved = shallowRef(readSaved())
  const state = computed(() => steps.value[steps.value.length - 1].state)
  const query = computed(() => makeQuery(state.value))
  const options = computed(() => ({
    weighting: state.value.weighting,
    excludeHousing: state.value.excludeHousing,
    seafood: state.value.seafood,
    memberEqual: state.value.memberEqual,
  }))
  const comparison = computed(() =>
    sources.map((source) => {
      const rows = getStances({ ...query.value, source })
      return { source, rows, ...score(rows, options.value) }
    }),
  )
  const current = computed(() => comparison.value.find((r) => r.source === state.value.source)!)
  // 当前来源和筛选条件下，全部 16 种口径的分差。只读汇总，不改变当前口径。
  const robustness = computed(() => multiverse(current.value.rows))
  const focusedScore = computed(() =>
    state.value.focus
      ? score(
          current.value.rows.filter((r) => r.participant === state.value.focus),
          options.value,
        )
      : null,
  )
  const summary = computed(() => activity(query.value))
  const profiles = computed(() =>
    members
      .map((name) => ({
        name,
        ...activity({ ...query.value, members: [name] }),
      }))
      .filter((r) => !query.value.members || query.value.members.includes(r.name)),
  )
  const simulation = computed(() => {
    if (!state.value.roster) return null
    return {
      before: simulate(baseRoster, options.value, query.value),
      after: simulate(state.value.roster, options.value, query.value),
    }
  })
  // 高亮与明细共用补证、行程锁定和筛选条件。焦点与文字查找只定位明细。
  const highlightScope = computed(() => evidenceScope(state.value))
  // 高亮集合：直接选中的对象记为 direct，按业务语义展开的相关对象记为 related。
  // 只标出范围内的对象；切换来源或改筛选时保留 ID，范围外的计入 hidden。
  const selection = computed(() => {
    const s = state.value
    const scope = highlightScope.value
    const marks = new Map<string, Mark>()
    const mark = (r: SelectRef, m: Mark) => {
      const k = refKey(r)
      if (m === 'direct' || !marks.has(k)) marks.set(k, m)
    }
    let hidden = 0
    for (const ref of s.highlight) {
      if (!inScope(ref, scope)) {
        hidden++
        continue
      }
      mark(ref, 'direct')
      for (const r of relatedRefs(ref, scope)) mark(r, 'related')
    }
    let brushed = 0
    if (s.timeBrush) {
      const [from, to] = s.timeBrush
      for (const v of getVisits(scope)) {
        if (v.time < from || v.time > to) continue
        brushed++
        const ref = { kind: 'visit', id: v.visit_id } as const
        mark(ref, 'direct')
        for (const r of relatedRefs(ref, scope)) mark(r, 'related')
      }
    }
    return { marks, hidden, brushed, active: s.highlight.length > 0 || s.timeBrush !== null }
  })
  function marked(kind: SelectableKind, id: string): Mark | null {
    return selection.value.marks.get(kind + ':' + id) ?? null
  }
  // 悬停只做临时联动，不写入历史，也不进入快照。
  const hovered = shallowRef<SelectRef | null>(null)
  const hoverMarks = computed(() => {
    const ref = hovered.value
    if (!ref || !inScope(ref, highlightScope.value)) return new Set<string>()
    return new Set([refKey(ref), ...relatedRefs(ref, highlightScope.value).map(refKey)])
  })
  function hover(ref: SelectRef | null) {
    hovered.value = ref
  }
  function isHovered(kind: SelectableKind, id: string) {
    return hoverMarks.value.has(kind + ':' + id)
  }
  const filterCount = computed(() => {
    const f = state.value.filters
    return [f.members.length, f.meeting, f.topic, f.from || f.to, f.place].filter(Boolean).length
  })

  // 明细跟随焦点，汇总仍以显式筛选条件为准。补证模式只展示记者版新增的关系。
  const detailQuery = computed(() => evidenceQuery(state.value))
  const records = computed(() => recordList(state.value))
  const selectionChanged = shallowRef(false)
  const selected = computed(
    () => records.value.find((r) => r.id === state.value.recordId) ?? records.value[0],
  )
  const visits = computed(() => {
    const r = selected.value
    return r?.kind === 'trip' ? getVisits({ ...detailQuery.value, tripIds: [r.id] }) : []
  })

  function change(label: string, patch: Partial<View>) {
    id.parse(label)
    // 点来源圆环、指控或补证入口和顶部切源遵循同一规则。
    // 只换人时保留画像手选的参照方，打开记者版也继续与该方对照。
    const fromParty = patch.source === 'TROUT' || patch.source === 'FILAH'
    const next = view.parse({
      ...state.value,
      // 从其他章节定位记录或改变人员范围时，退出旧的同项对照。
      ...(patch.recordId !== undefined || patch.filters || patch.focus !== undefined
        ? { actorEdge: undefined }
        : {}),
      ...patch,
      ...(fromParty && patch.profileBase === undefined ? { profileBase: patch.source } : {}),
    })
    const moved = reconcile(next)
    if (JSON.stringify(next) === JSON.stringify(state.value)) return
    selectionChanged.value = moved
    steps.value = [...steps.value.slice(-99), { label, state: next }]
  }
  function chooseSource(next: Source) {
    change('查看' + sourceName[next], {
      source: next,
      missing: false,
    })
  }
  function focus(person: string | null) {
    const r = selected.value
    const keep = r && (!person || person === r.person)
    change(person ? '聚焦 ' + person : '清除焦点', {
      focus: person,
      recordId: keep ? r.id : null,
      search: '',
    })
  }
  function applyFilters(f: Filters) {
    const active = f.members.length || f.topic || f.meeting || f.place || f.from || f.to
    const prev = state.value.focus
    change(active ? '应用筛选条件' : '清空筛选条件', {
      filters: f,
      recordId: null,
      search: '',
      focus: prev && f.members.length && !f.members.includes(prev) ? null : prev,
    })
  }
  function toggleLock() {
    if (state.value.lock) {
      change('解除行程锁定', { lock: null })
    } else {
      const ids = getTrips(query.value).map((r) => r.trip_id)
      if (!ids.length) return
      change('锁定 ' + ids.length + ' 次行程', {
        lock: { source: state.value.source, ids },
        tab: 'trip',
        focus: null,
        recordId: null,
        missing: false,
        search: '',
      })
    }
  }
  function describe(refs: SelectRef[]) {
    if (refs.length !== 1) return refs.length + ' 个对象'
    const r = refs[0]
    const row = getEvidence(r.kind, r.id) as { name?: string; title?: string } | undefined
    return kindName[r.kind] + ' ' + (row?.name ?? (r.kind === 'topic' ? topicName[r.id] : undefined) ?? r.id)
  }
  /** 用一组对象替换高亮。传空数组或 null 清除对象高亮，时间刷选保留。 */
  function select(refs: SelectRef[] | null, label?: string) {
    const list = [...new Map((refs ?? []).map((r) => [refKey(r), { kind: r.kind, id: r.id }])).values()]
    change(label ?? (list.length ? '高亮 ' + describe(list) : '清除对象高亮'), { highlight: list })
  }
  function toggleSelect(ref: SelectRef) {
    const has = state.value.highlight.some((r) => refKey(r) === refKey(ref))
    const list = has
      ? state.value.highlight.filter((r) => refKey(r) !== refKey(ref))
      : [...state.value.highlight, { kind: ref.kind, id: ref.id }]
    change((has ? '移出高亮 ' : '加入高亮 ') + describe([ref]), { highlight: list })
  }
  /** 时间段刷选，格式为 YYYY-MM-DD HH:MM:SS，含两端。拖动结束时调用一次，避免历史过长。 */
  function brushTime(range: [string, string] | null) {
    change(range ? '刷选 ' + range[0].slice(5, 16) + ' 至 ' + range[1].slice(5, 16) : '清除时间刷选', {
      timeBrush: range,
    })
  }
  function clearSelection() {
    change('清除高亮', { highlight: [], timeBrush: null })
  }
  function setRoster(roster: string[] | null) {
    change(roster ? '模拟名单 · ' + roster.join(' / ') : '退出名单模拟', { roster })
  }
  function reset() {
    hover(null)
    change('重置调查', initialView())
  }
  function rewind(index: number) {
    if (steps.value[index]) {
      hover(null)
      selectionChanged.value = false
      steps.value = steps.value.slice(0, index + 1)
    }
  }
  function capture(name: string): Snapshot {
    return snapshot.parse({ version: schemaVersion, createdAt: Date.now(), name, steps: steps.value })
  }
  function persist(list: Snapshot[]) {
    saved.value = list
    try {
      localStorage.setItem(storageKey, JSON.stringify({ snapshots: list.map(packSnapshot) }))
      return true
    } catch {
      return false
    }
  }
  function save(name: string) {
    return persist([capture(name), ...saved.value].slice(0, 12))
  }
  function forget(index: number) {
    return persist(saved.value.filter((_, i) => i !== index))
  }
  function restore(raw: unknown) {
    const valid = snapshot.parse(upgradeSnapshot(raw))
    for (const step of valid.steps) reconcile(step.state)
    hover(null)
    selectionChanged.value = false
    steps.value = valid.steps
  }

  return {
    state,
    query,
    options,
    comparison,
    current,
    robustness,
    focusedScore,
    summary,
    profiles,
    simulation,
    selection,
    highlightScope,
    marked,
    hovered,
    isHovered,
    filterCount,
    detailQuery,
    records,
    selectionChanged,
    selected,
    visits,
    steps,
    saved,
    change,
    chooseSource,
    focus,
    applyFilters,
    toggleLock,
    setRoster,
    select,
    toggleSelect,
    brushTime,
    clearSelection,
    hover,
    reset,
    rewind,
    capture,
    save,
    forget,
    restore,
  }
})
