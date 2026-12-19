import { computed, inject, provide, reactive, ref, watch, type InjectionKey } from 'vue'
import { activity } from '../../shared/analytics'
import { getTrips, getEvidence, type SelectableKind } from '../../shared/data'
import { sourceName, shortName, zoneName } from '../../shared/labels'
import { useInvestigation } from '../../shared/store'
import type { Source, Visit } from '../../shared/types'
import {
  buildMeetings,
  buildTravel,
  compareTrips,
  geography,
  type Day,
  type CityPair,
  type Journey,
  type MeetingCell,
  type Reference,
} from './model'

export const fmt = (n: number) => n.toLocaleString('en-US')
export const dateLabel = (s: string) => s.slice(5, 10).replace('-', '.')
export const zones = ['government', 'commercial', 'tourism', 'connector', 'residential', 'industrial'].map(
  (key) => ({ key, color: 'var(--zone-' + key + ')', name: zoneName[key] }),
)
export const zoneColor = (key: string | null) => zones.find((z) => z.key === key)?.color ?? 'var(--oa-muted)'
export type Edition = 'paper' | 'night'

export type Mode = 'map' | 'meetings' | 'compare'
export type Pane =
  | { kind: 'overview' }
  | { kind: 'places'; city?: string; zone?: string }
  | { kind: 'place'; id: string }
  | { kind: 'list'; title: string; ids: string[] }
  | { kind: 'trip'; id: string }

export function createAtlas(start: Mode) {
  const store = useInvestigation()
  const mode = ref<Mode>(start === 'meetings' ? 'meetings' : 'map')
  const resetIndex = ref(0)
  const stack = ref<Pane[]>([])
  const pane = computed<Pane>(() => stack.value.at(-1) ?? { kind: 'overview' })
  const state = computed(() => store.state)
  // 明细的搜索词与个人焦点只用于定位。补证、显式筛选和锁定行程都限制图上的样本。
  const scope = computed(() => store.highlightScope)
  const summary = computed(() => (state.value.missing ? activity(scope.value) : store.summary))
  const people = computed(() =>
    state.value.missing
      ? store.profiles.map((p) => ({ name: p.name, ...activity({ ...scope.value, members: [p.name] }) }))
      : store.profiles,
  )
  const board = computed(() => buildMeetings(scope.value))
  const comparisonSource = computed<Reference | null>(() => {
    const s = state.value
    if (s.source !== 'journalist' || !s.lock || s.lock.source === 'journalist') return null
    return s.lock.source
  })
  const reference = computed<Reference>(
    () => comparisonSource.value ?? (state.value.source === 'journalist' ? 'FILAH' : state.value.source),
  )
  const compare = computed(() =>
    mode.value === 'compare' && comparisonSource.value
      ? compareTrips(scope.value, comparisonSource.value)
      : null,
  )
  const travel = computed(() => compare.value?.after ?? buildTravel(scope.value))
  const geo = computed(() => geography(travel.value.visits))
  const beforeGeo = computed(() => (compare.value ? geography(compare.value.before.visits) : null))
  const extraIds = computed(() => new Set(compare.value?.extra.map((v) => v.visit_id)))
  const selected = computed(() => state.value.highlight)
  const contextKey = computed(() =>
    JSON.stringify([state.value.source, state.value.filters, state.value.missing, state.value.lock]),
  )
  const activeCell = computed(() => {
    const s = state.value
    if (s.tab !== 'stance' || !s.recordId) return
    return board.value.rows
      .find((r) => r.name === s.focus)
      ?.cells.find((c) => c.records.some((r) => r.stance_id === s.recordId))
  })
  const previewDay = ref<Day | null>(null)
  const cityHover = ref<string | null>(null)
  const previewPair = ref<CityPair | null>(null)
  const previewIds = computed(() => new Set(previewPair.value?.ids))
  const focus = computed(() => state.value.focus)
  // 会议记录高亮可以关联到人，但不会凭空选中行程。仅在有出行对象时淡化其他到访。
  const highlighted = computed(() =>
    [...store.selection.marks.keys()].some((key) => /^(visit|trip|place):/.test(key)),
  )
  const cityPlaces = computed(() => new Set(geo.value.cities.find((c) => c.id === cityHover.value)?.placeIds))
  function marked(kind: SelectableKind, id: string) {
    return store.marked(kind, id)
  }
  function hovered(kind: SelectableKind, id: string) {
    return (kind === 'trip' && previewIds.value.has(id)) || store.isHovered(kind, id)
  }
  function clearHover() {
    store.hover(null)
    previewPair.value = null
    previewDay.value = null
    cityHover.value = null
  }
  function hover(kind: SelectableKind, id: string) {
    store.hover({ kind, id })
  }
  function lit(v: Visit) {
    return !!marked('visit', v.visit_id)
  }
  const notice = ref('')
  function toOverview() {
    stack.value = []
    clearHover()
    notice.value = ''
  }
  function recoverPane() {
    toOverview()
    const s = state.value
    const place = s.highlight.find((r) => r.kind === 'place')
    if (place && s.highlight.length === 1 && geo.value.places.some((p) => p.id === place.id))
      stack.value = [{ kind: 'place', id: place.id }]
    else if (s.tab === 'trip' && s.recordId && travel.value.byId.has(s.recordId))
      stack.value = [{ kind: 'trip', id: s.recordId }]
  }
  watch(
    contextKey,
    () => {
      if (mode.value === 'compare' && !comparisonSource.value) mode.value = 'map'
      recoverPane()
    },
    { flush: 'sync' },
  )
  store.$onAction(({ name, after }) => {
    if (name === 'reset' || name === 'restore' || name === 'rewind')
      after(() => {
        resetIndex.value++
        recoverPane()
        mode.value = state.value.tab === 'stance' && state.value.recordId ? 'meetings' : 'map'
      })
  })
  function navigate(next: Pane) {
    clearHover()
    notice.value = ''
    stack.value = [...stack.value.slice(-6), next]
  }
  function back() {
    stack.value.pop()
    clearHover()
  }
  function selectSource(source: Source) {
    if (source === state.value.source && !state.value.missing) return
    store.chooseSource(source)
    toOverview()
  }
  function referenceTrips(source: Reference) {
    const q = { ...store.query, source, tripIds: undefined }
    return getTrips(q).map((t) => t.trip_id)
  }
  // 入口明确显示将锁定的来源和数量。已有该来源的锁定时沿用它，切换基准才重新取样。
  function startComparison(source: Reference) {
    const s = state.value
    const ids = s.lock?.source === source ? s.lock.ids : referenceTrips(source)
    if (!ids.length) {
      notice.value = '当前条件下没有' + sourceName[source] + '行程，请调整筛选或更换来源。'
      return
    }
    store.change('锁定' + sourceName[source] + ' ' + ids.length + ' 次行程，与记者版对照', {
      source: 'journalist',
      lock: { source, ids },
      tab: 'trip',
      recordId: null,
      missing: false,
      search: '',
    })
    mode.value = 'compare'
    toOverview()
  }
  function show(m: Mode) {
    if (m === mode.value) return
    if (m === 'compare') startComparison(reference.value)
    else {
      mode.value = m
      recoverPane()
    }
  }
  function lock() {
    store.toggleLock()
    if (!state.value.lock && mode.value === 'compare') mode.value = 'map'
  }
  function clearHighlight() {
    store.select(null)
    toOverview()
  }
  function selectPlace(id: string) {
    store.select([{ kind: 'place', id }], '高亮地点 · ' + (getEvidence('place', id)?.name || id))
    if (pane.value.kind !== 'place' || pane.value.id !== id) navigate({ kind: 'place', id })
  }
  function selectGroup(filter: { city?: string; zone?: string }) {
    const refs = geo.value.places
      .filter((p) => {
        const place = getEvidence('place', p.id)
        return (
          (!filter.zone || filter.zone === place?.zone) &&
          (!filter.city || filter.city === place?.nearest_city)
        )
      })
      .map((p) => ({ kind: 'place' as const, id: p.id }))
    store.select(refs, '高亮' + (filter.city || zoneName[filter.zone!]) + '的 ' + refs.length + ' 个地点')
    stack.value = []
    navigate({ kind: 'places', ...filter })
  }
  function list(title: string, ids: string[], highlight = false) {
    if (highlight)
      store.select(
        ids.map((id) => ({ kind: 'trip', id })),
        '高亮' + title + ' · ' + ids.length + ' 次行程',
      )
    navigate({ kind: 'list', title, ids })
  }
  function selectPerson(name: string) {
    const on = focus.value !== name
    store.focus(on ? name : null)
    toOverview()
    if (on && mode.value !== 'meetings')
      list(
        shortName(name) + ' 的行程',
        travel.value.journeys.filter((j) => j.trip.person_id === name).map((j) => j.trip.trip_id),
      )
  }
  function openTrip(j: Journey) {
    const id = j.trip.trip_id
    store.change('回查 ' + id + ' · ' + j.trip.person_id, {
      tab: 'trip',
      recordId: id,
      focus: j.trip.person_id,
      search: '',
      highlight: [{ kind: 'trip', id }],
    })
    if (pane.value.kind !== 'trip' || pane.value.id !== id) navigate({ kind: 'trip', id })
  }
  function openDay(d: Day) {
    if (d.journeys.length === 1) openTrip(d.journeys[0])
    else
      list(
        shortName(d.name) + ' · ' + dateLabel(d.date),
        d.journeys.map((j) => j.trip.trip_id),
      )
  }
  function openCell(c: MeetingCell, id = c.records[0]?.stance_id) {
    if (!id) return
    store.change('第 ' + c.no + ' 场 · ' + c.name, {
      tab: 'stance',
      recordId: id,
      focus: c.name,
      search: '',
      highlight: c.records.map((r) => ({ kind: 'stance' as const, id: r.stance_id })),
    })
    clearHover()
  }
  function closeCell() {
    store.change('返回会议概览', { recordId: null, focus: null, highlight: [] })
    clearHover()
  }
  if (start === 'compare') startComparison(reference.value)
  else recoverPane()
  return reactive({
    store,
    mode,
    resetIndex,
    pane,
    scope,
    state,
    summary,
    people,
    board,
    comparisonSource,
    reference,
    compare,
    travel,
    geo,
    beforeGeo,
    extraIds,
    selected,
    activeCell,
    focus,
    previewDay,
    cityHover,
    previewPair,
    cityPlaces,
    notice,
    highlighted,
    marked,
    hovered,
    hover,
    clearHover,
    lit,
    back,
    toOverview,
    navigate,
    selectSource,
    referenceTrips,
    startComparison,
    show,
    lock,
    clearHighlight,
    selectPlace,
    selectGroup,
    list,
    selectPerson,
    openTrip,
    openDay,
    openCell,
    closeCell,
  })
}

const key: InjectionKey<ReturnType<typeof createAtlas>> = Symbol('Oceanus activity atlas')
export function provideAtlas(start: Mode) {
  const atlas = createAtlas(start)
  provide(key, atlas)
  return atlas
}
export function useAtlas() {
  const atlas = inject(key)
  if (!atlas) throw Error('活动图谱需要共享调查状态')
  return atlas
}
