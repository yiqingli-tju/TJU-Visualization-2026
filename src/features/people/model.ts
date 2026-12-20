import {
  db,
  diffIds,
  getEvidence,
  getNeighbors,
  getStances,
  getTrips,
  getVisits,
  inScope,
} from '../../shared/data'
import { activity, reasons, score, type ScoreOptions } from '../../shared/analytics'
import type { Query, Source, Stance } from '../../shared/types'
export const debateId = 'affordable_housing_Meeting_7_Debate_Discussion'
export type Party = 'TROUT' | 'FILAH'
const individual = (q: Query, person: string) => (!q.members || q.members.includes(person) ? [person] : [])
// 两方、记者版是实际来源。并集是两方按 ID 去重的派生集合。
export function portrait(q: Query, name: string, options: ScoreOptions, party: Party) {
  const scope = { ...q, members: individual(q, name), missingFrom: undefined }
  const ref = { ...scope, source: 'journalist' as const }
  const sources = (['TROUT', 'FILAH', 'journalist'] as const).map((source) => {
    const sub = { ...scope, source }
    return { source, ...activity(sub), score: score(getStances(sub), options) }
  })
  const left = { ...scope, source: party }
  const v = new Set(diffIds('visit', left, ref).rightOnly)
  const t = new Set(diffIds('trip', left, ref).rightOnly)
  const s = new Set(diffIds('stance', left, ref).rightOnly)
  const additions = {
    visits: getVisits(ref).filter((r) => v.has(r.visit_id)),
    trips: getTrips(ref).filter((r) => t.has(r.trip_id)),
    stances: getStances(ref).filter((r) => s.has(r.stance_id)),
  }
  return {
    name,
    sources,
    additions,
    party,
    original: sources[party === 'TROUT' ? 0 : 1],
    complete: sources[2],
  }
}
// 用相同的行程集合核对两边。选地点会限制到访，不先删除一方缺失该地点的整趟行程。
export function omissions(q: Query) {
  const party = { ...q, missingFrom: undefined, source: 'FILAH' as const }
  const trips = getTrips({ ...party, places: undefined })
  const tripIds = trips.map((t) => t.trip_id)
  const beforeQuery = { ...party, tripIds },
    afterQuery = { ...party, tripIds, source: 'journalist' as const }
  const before = getVisits(beforeQuery),
    after = getVisits(afterQuery)
  const ids = new Set(diffIds('visit', beforeQuery, afterQuery).rightOnly)
  const names = [...new Set(trips.map((t) => t.person_id))]
  const rows = names.map((name) => {
    const observed = before.filter((v) => v.person_id === name)
    const population = after.filter((v) => v.person_id === name)
    const missing = population.filter((v) => ids.has(v.visit_id))
    return {
      name,
      missing,
      before: observed.length,
      after: population.length,
      lost: missing.length,
      rate: population.length ? missing.length / population.length : null,
    }
  })
  const byCount = [...rows].sort((a, b) => b.lost - a.lost || a.name.localeCompare(b.name))
  const byRate = [...rows].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name))
  const all = getVisits({ ...afterQuery, tripIds: q.tripIds })
  return {
    byCount,
    byRate,
    tripIds,
    trips: tripIds.length,
    before: before.length,
    after: after.length,
    lost: ids.size,
    all: all.length,
    elsewhere: all.length - after.length,
  }
}
export function reasonIndex(q: Query) {
  return reasons(getStances(q))
}
export function textComparison(q: Query) {
  return (['TROUT', 'FILAH', 'union', 'journalist'] as Source[]).map((source) => {
    const r = reasonIndex({ ...q, source, missingFrom: undefined })
    return { source, count: r.count, distinct: r.distinct, missing: r.missing }
  })
}
export function neighborhood(q: Query, itemId: string) {
  const data = getStances(q)
  const rows = data.filter((r) => r.item_id === itemId)
  const neighbors = rows.length ? getNeighbors('item', itemId, q.source) : []
  const evidence = new Set(neighbors.filter((e) => e.evidence.kind === 'stance').map((e) => e.evidence.id))
  const people = rows.filter((r) => evidence.has(r.stance_id))
  const topic = neighbors.find((n) => n.kind === 'topic' && inScope({ kind: 'topic', id: n.id }, q))
  const meeting = neighbors.find((n) => n.kind === 'meeting' && inScope({ kind: 'meeting', id: n.id }, q))
  const connected = neighbors.filter(
    (n) =>
      n.kind === 'item' && inScope({ kind: 'item', id: n.id }, q) && data.some((r) => r.item_id === n.id),
  )
  return {
    people,
    topic,
    meeting,
    connected,
    item: people.length ? getEvidence('item', itemId, q.source) : undefined,
  }
}
export const originalOrder = (rows: Stance[]) =>
  [...rows].sort((a, b) => a.meeting_no - b.meeting_no || a.stance_id.localeCompare(b.stance_id))
export const reporterMembers = db.members.map((m) => m.person_id)
