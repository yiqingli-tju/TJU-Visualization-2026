import { computed, shallowRef } from 'vue'
import { getEvidence, visible } from '../../shared/data'
import { useInvestigation, members, type View } from '../../shared/store'
import {
  register,
  resolvePassage,
  pointedVisit,
  speakerRows,
  statementPatch,
  visitPatch,
  clock,
  stamp,
  type Moment,
  type Passage,
  type Waypoint,
} from './model'
import type { Stance } from '../../shared/types'

export function useDesk() {
  const store = useInvestigation()
  const state = computed(() => store.state)
  // Only rebuild geography when the population changes. Moving the cursor should not
  // recreate every journey (or interrupt the current animation).
  const scope = computed<typeof store.highlightScope>((previous) => {
    const next = store.highlightScope
    return previous && JSON.stringify(previous) === JSON.stringify(next) ? previous : next
  })
  const logs = computed(() => register(scope.value))
  const eligible = computed(() =>
    members.filter((n) => !scope.value.members || scope.value.members.includes(n)),
  )
  const explicitVisit = computed(() => pointedVisit(state.value))
  const peek = shallowRef<string>()
  const tripPreview = shallowRef<{ trip: Passage; moment: Moment }>()
  const pinnedName = computed(() => {
    const s = state.value
    const trip = s.highlight.find((r) => r.kind === 'trip')
    const place = s.highlight.find((r) => r.kind === 'place')
    const bySite = place ? eligible.value.find((n) => logs.value.get(n)?.sites.has(place.id)) : undefined
    const record = s.recordId
      ? s.tab === 'trip'
        ? getEvidence('trip', s.recordId)?.person_id
        : getEvidence('stance', s.recordId)?.participant
      : undefined
    const preferred = [
      s.focus,
      record,
      explicitVisit.value?.person_id,
      trip && getEvidence('trip', trip.id)?.person_id,
      bySite,
    ]
    return (
      preferred.find((p) => p && eligible.value.includes(p)) ??
      (logs.value.get('Teddy Goldstein')?.trips.some((t) => t.id === 'trip_116')
        ? 'Teddy Goldstein'
        : eligible.value.find((n) => logs.value.has(n))) ??
      eligible.value[0]
    )
  })
  const name = computed(() =>
    peek.value && eligible.value.includes(peek.value) ? peek.value : pinnedName.value,
  )
  const lastWords = new Map<string, string>()
  const log = computed(() => logs.value.get(name.value))
  const remembered = new Map<string, string>()
  // Explicitly entering the hearing desk preserves the last trip by person. A meeting
  // has no implied link to a visit date.
  const fallbackSpeech = shallowRef(false)
  const speech = computed(
    () =>
      state.value.tab === 'stance' &&
      Boolean(
        state.value.recordId ||
          state.value.highlight.some((r) => r.kind === 'stance') ||
          fallbackSpeech.value,
      ),
  )
  const cursor = computed(() => {
    const p = tripPreview.value
    if (p && log.value?.trips.includes(p.trip))
      return { journey: p.trip, moment: p.moment, index: p.trip.moments.indexOf(p.moment) }
    return log.value && resolvePassage(log.value, state.value, remembered.get(name.value))
  })
  const voices = computed(() => speakerRows(scope.value, name.value))
  const speaking = computed(() => {
    const s = state.value
    const pin = s.highlight.find((r) => r.kind === 'stance')
    return (
      voices.value.find((v) => v.stance_id === s.recordId) ??
      voices.value.find((v) => v.stance_id === pin?.id) ??
      voices.value.find((v) => v.stance_id === lastWords.get(name.value)) ??
      voices.value.find((v) => v.reason !== null && v.sentiment !== null) ??
      voices.value[0]
    )
  })
  const constrained = computed(() =>
    Boolean(scope.value.dateRange || scope.value.tripIds || scope.value.places || scope.value.missingFrom),
  )
  const people = computed(() =>
    eligible.value.map((n) => ({
      name: n,
      log: logs.value.get(n),
      statements: speakerRows(scope.value, n).length,
    })),
  )
  const exact = computed(() =>
    explicitVisit.value?.time === cursor.value?.moment.time ? explicitVisit.value?.visit_id : undefined,
  )
  function select(t: Passage, m: Moment, p?: Waypoint) {
    fallbackSpeech.value = false
    peek.value = undefined
    tripPreview.value = undefined
    remembered.set(t.person, (p ?? m.points[0]).visit_id)
    store.change(
      '查看 ' + t.person + ' · ' + t.id + ' · ' + stamp(m.time) + ' ' + clock(m.time),
      visitPatch(t, m, scope.value, p),
    )
  }
  function step(d: number) {
    if (!cursor.value || !log.value) return
    const list = log.value.trips,
      t = list[list.indexOf(cursor.value.journey) + d]
    if (t) select(t, t.moments[0])
  }
  function read(r: Stance) {
    if (cursor.value) remembered.set(name.value, exact.value ?? cursor.value.moment.points[0].visit_id)
    peek.value = undefined
    lastWords.set(r.participant, r.stance_id)
    fallbackSpeech.value = false
    store.change('第 ' + r.meeting_no + ' 场 · ' + r.participant, statementPatch(r, scope.value))
  }
  function showVoice(person: string) {
    if (cursor.value && !speech.value)
      remembered.set(name.value, exact.value ?? cursor.value.moment.points[0].visit_id)
    const rows = speakerRows(scope.value, person)
    const candidate = rows.find((v) => v.reason && v.sentiment !== null) ?? rows[0]
    if (candidate) read(candidate)
    else {
      fallbackSpeech.value = true
      store.change('核对 ' + person + ' 的会议记录', {
        focus: person,
        tab: 'stance',
        recordId: null,
        search: '',
        highlight: [],
      })
    }
  }
  function showLog(person: string) {
    fallbackSpeech.value = false
    const catalog = logs.value.get(person)
    if (catalog) {
      const s = resolvePassage(
        catalog,
        { tab: 'trip', recordId: null, highlight: [], timeBrush: state.value.timeBrush },
        remembered.get(person),
      )
      select(s.journey, s.moment)
    } else
      store.change('核对 ' + person + ' 的行程', {
        focus: person,
        tab: 'trip',
        recordId: null,
        search: '',
        highlight: [],
      })
  }
  function selectPerson(person: string) {
    if (speech.value) showVoice(person)
    else showLog(person)
  }
  function commitTrip(patch: Partial<View> = {}) {
    const c = cursor.value
    if (!c) return
    const point = c.moment.points.find((v) => v.visit_id === exact.value)
    store.change('联动核对 ' + c.journey.id, {
      ...visitPatch(c.journey, c.moment, scope.value, point),
      ...patch,
    })
  }
  function navigateVisit(v: Waypoint) {
    const t = logs.value.get(v.person_id)?.trips.find((t) => t.id === v.trip_id)
    const m = t?.moments.find((m) => m.time === v.time)
    if (t && m) select(t, m, v)
  }
  store.$onAction(({ name, after }) => {
    if (['restore', 'reset', 'rewind'].includes(name))
      after(() => {
        remembered.clear()
        lastWords.clear()
        peek.value = undefined
        fallbackSpeech.value = false
      })
  })
  return {
    store,
    state,
    scope,
    people,
    log,
    name,
    pinnedName,
    peek,
    tripPreview,
    speech,
    voices,
    speaking,
    cursor,
    constrained,
    exact,
    select,
    step,
    showVoice,
    showLog,
    read,
    selectPerson,
    navigateVisit,
    commitTrip,
  }
}
