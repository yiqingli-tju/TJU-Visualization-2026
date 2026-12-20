import { group } from 'd3'
import { getEvidence, getStances, getVisits, millis, visible } from '../../shared/data'
import type { Query, Visit, Stance } from '../../shared/types'
import { zoneName } from '../../shared/labels'
import { calendar } from '../activities/model'
import type { View } from '../../shared/store'
import { score, type ScoreOptions } from '../../shared/analytics'

export const materials = ['TROUT', 'FILAH', 'journalist'] as const
export type Material = (typeof materials)[number]
export const materialTitle = { TROUT: 'TROUT', FILAH: 'FILAH', journalist: '记者版' }
export const stamp = (date: string) => date.slice(5, 10).replace('-', '.')
export const clock = (time: string) => time.slice(11, 16)
export function siteName(id: string) {
  const place = getEvidence('place', id)!
  return place.name_source === 'generated' ? (zoneName[place.zone ?? ''] ?? '地点') + ' · ' + id : place.name
}
export type Waypoint = Visit & {
  lon: number
  lat: number
  site: string
  presence: Record<Material, 'edge' | 'node' | 'absent'>
}
export function waypoint(v: Visit): Waypoint {
  const p = getEvidence('place', v.place_id)!
  if (p.lon === null || p.lat === null) throw new Error('到访缺少坐标 ' + v.visit_id)
  const status = (s: Material) => (visible(v, s) ? 'edge' : visible(p, s) ? 'node' : 'absent')
  return {
    ...v,
    lon: p.lon,
    lat: p.lat,
    site: siteName(v.place_id),
    presence: { TROUT: status('TROUT'), FILAH: status('FILAH'), journalist: status('journalist') },
  }
}
export interface Moment {
  time: string
  day: string
  fraction: number
  points: Waypoint[]
}
export interface Passage {
  id: string
  person: string
  start: string
  points: Waypoint[]
  moments: Moment[]
}
export function splitTrips(rows: Waypoint[]): Passage[] {
  return [...group(rows, (v) => v.trip_id)]
    .map(([id, points]) => {
      const trip = getEvidence('trip', id)!
      const ordered = Array.from(group(points, (v) => v.time)).sort(([a], [b]) => a.localeCompare(b))
      const first = millis(ordered[0][0])
      const span = millis(ordered[ordered.length - 1][0]) - first
      const moments = ordered.map(([time, rows]) => ({
        time,
        day: time.slice(0, 10),
        points: rows,
        fraction: span ? (millis(time) - first) / span : 0.5,
      }))
      return { id, person: trip.person_id, start: trip.start, points, moments }
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
}
function makeLog(points: Waypoint[]) {
  const ordered = points.slice().sort((a, b) => a.time.localeCompare(b.time) || a.seq - b.seq)
  const days = group(ordered, (v) => v.time.slice(0, 10))
  return {
    points: ordered,
    trips: splitTrips(points),
    days: calendar.map((date) => ({ date, visits: days.get(date) ?? [] })),
    sites: group(ordered, (v) => v.place_id),
  }
}
export type PersonLog = ReturnType<typeof makeLog>
export function register(q: Query) {
  // Compare identical trip IDs. Keep the lock, date, place, member and explicit omitted-trip restriction.
  // Source preview never narrows the reporter denominator.
  const points = getVisits({ ...q, source: 'journalist' }).map(waypoint)
  return new Map(
    Array.from(
      group(points, (v) => v.person_id),
      ([p, rows]) => [p, makeLog(rows)],
    ),
  )
}
export function pointedVisit(s: Pick<View, 'highlight'>) {
  const v = s.highlight.find((r) => r.kind === 'visit')
  return v && getEvidence('visit', v.id)
}
export function resolvePassage(
  log: PersonLog,
  state: Pick<View, 'recordId' | 'highlight' | 'tab' | 'timeBrush'>,
  last?: string,
) {
  const visit = pointedVisit(state)
  const pickedTrip = state.highlight.find((r) => r.kind === 'trip')
  const site = state.highlight.find((r) => r.kind === 'place')
  const explicit = state.tab === 'trip' ? log.trips.find((t) => t.id === state.recordId) : undefined
  const viaVisit = log.trips.find((t) => t.id === visit?.trip_id)
  const viaTrip = log.trips.find((t) => t.id === pickedTrip?.id)
  const range = state.timeBrush
  const inBrush = (p: Waypoint) => range !== null && p.time >= range[0] && p.time <= range[1]
  const match = log.points.find((v) => v.place_id === site?.id) ?? log.points.find(inBrush)
  const lastSeen = last && getEvidence('visit', last)
  const journey =
    explicit ??
    viaVisit ??
    viaTrip ??
    log.trips.find((t) => t.id === match?.trip_id) ??
    log.trips.find((t) => lastSeen && t.id === lastSeen.trip_id) ??
    log.trips.find((t) => t.id === 'trip_116') ??
    log.trips[0]
  const selected =
    journey.points.find((v) => v.visit_id === visit?.visit_id) ??
    journey.points.find((v) => v.place_id === site?.id) ??
    journey.points.find(inBrush) ??
    journey.points.find((v) => v.visit_id === last)
  const moment =
    journey.moments.find((m) => m.time === selected?.time) ??
    journey.moments.reduce((a, m) => (m.points.length >= a.points.length ? m : a))
  return { journey, moment, index: journey.moments.indexOf(moment) }
}
export function visitPatch(t: Passage, m: Moment, scope: Query, exact?: Waypoint): Partial<View> {
  // A dossier may be absent from the current source. Keep the requested IDs as hidden highlights,
  // never substitute the first unrelated visible record for the one the user chose.
  const included =
    m.points.some((v) => visible(v, scope.source)) ||
    t.points.some((v) => visible(v, scope.source)) ||
    (!scope.places && !!getEvidence('trip', t.id, scope.source))
  return {
    tab: 'trip',
    focus: t.person,
    search: '',
    recordId: included ? t.id : null,
    highlight: (exact ? [exact] : m.points).map((v) => ({ kind: 'visit', id: v.visit_id })),
  }
}
export function dayTrip(log: PersonLog, index: number, current?: string) {
  const day = log.days[index]
  if (!day?.visits.length) return
  const point = day.visits.find((v) => v.trip_id === current) ?? day.visits[0]
  const trip = log.trips.find((t) => t.id === point.trip_id)!
  return { trip, moment: trip.moments.find((m) => m.time === point.time)! }
}
export function speakerRows(q: Query, person: string) {
  if (q.members && !q.members.includes(person)) return []
  return getStances({ ...q, source: 'journalist', missingFrom: undefined, members: [person] }).sort(
    (a, b) => a.meeting_no - b.meeting_no || a.item_id.localeCompare(b.item_id),
  )
}
// Keep the real score and a one-member restoration separate. Recompute with the shared weights.
export function materialGaps(q: Query, options: ScoreOptions, person: string) {
  const all = getStances({ ...q, source: 'journalist', missingFrom: undefined })
  return materials.map((source) => {
    const original = all.filter((r) => visible(r, source))
    const absent = all.filter((r) => r.participant === person && !visible(r, source))
    const before = score(original, options)
    const after = score([...original, ...absent], options)
    return {
      source,
      before,
      after,
      absent,
      original,
      scored: after.ids.filter((id) => absent.some((r) => r.stance_id === id)).length,
    }
  })
}
/** One point per true evidence edge. Meeting numbers are ordered; IDs break ties,
 * so intermediate scores are a replay order, not a claim about chronology. */
export function restorationPath(source: ReturnType<typeof materialGaps>[number], options: ScoreOptions) {
  const rows = [...source.absent].sort(
    (a, b) =>
      a.meeting_no - b.meeting_no ||
      a.item_id.localeCompare(b.item_id) ||
      a.stance_id.localeCompare(b.stance_id),
  )
  const included = new Set<string>()
  const start = {
    gap: source.before.gap,
    scored: 0,
    ids: [] as string[],
    edge: undefined as Stance | undefined,
  }
  const steps = [start]
  const aggregate = [...source.original]
  for (const edge of rows) {
    included.add(edge.stance_id)
    aggregate.push(edge)
    const result = score(aggregate, options)
    const ids = result.ids.filter((id) => included.has(id))
    steps.push({ gap: result.gap, scored: ids.length, ids, edge })
  }
  return { rows, steps }
}
export function statementPatch(r: Stance, q: Query): Partial<View> {
  const inSource = visible(r, q.source) && (!q.missingFrom || !visible(r, q.missingFrom))
  return {
    tab: 'stance',
    focus: r.participant,
    search: '',
    recordId: inSource ? r.stance_id : null,
    highlight: [{ kind: 'stance', id: r.stance_id }],
  }
}
