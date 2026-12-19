import bundle from '../../data/clean/mc2_clean.json'
import type { Database, ItemLink, ItemPlace, Query, Source, SourceFlags, Stance, Trip, Visit } from './types'

/** 记者版主表，含记者版补全的属性。整表只读，单方统计优先使用下面的查询函数。 */
export const db = bundle as Database
for (const rows of Object.values(db)) {
  rows.forEach(Object.freeze)
  Object.freeze(rows)
}
Object.freeze(db)

export function visible(row: SourceFlags, source: Source): boolean {
  switch (source) {
    case 'journalist':
      return true
    case 'TROUT':
      return row.in_TROUT
    case 'FILAH':
      return row.in_FILAH
    case 'union':
      return row.in_TROUT || row.in_FILAH
  }
}

function index<T>(rows: readonly T[], key: (row: T) => string) {
  const byId = new Map<string, T>()
  for (const row of rows) {
    const id = key(row)
    if (!id || byId.has(id)) throw new Error('清洗表缺少 ID 或 ID 重复：' + id)
    byId.set(id, row)
  }
  return byId
}

// 两张关系表没有独立的边 ID，使用稳定复合键，拒绝静默覆盖。
export const itemLinkId = (r: ItemLink) => [r.discussion_id, r.plan_id].join('|')
export const itemPlaceId = (r: ItemPlace) => [r.item_id, r.place_id, r.relation].join('|')
const indices = {
  member: index(db.members, (r) => r.person_id),
  organization: index(db.organizations, (r) => r.org_id),
  meeting: index(db.meetings, (r) => r.meeting_id),
  topic: index(db.topics, (r) => r.topic_id),
  item: index(db.items, (r) => r.item_id),
  item_link: index(db.item_links, itemLinkId),
  item_place: index(db.item_places, itemPlaceId),
  stance: index(db.stances, (r) => r.stance_id),
  place: index(db.places, (r) => r.place_id),
  trip: index(db.trips, (r) => r.trip_id),
  visit: index(db.visits, (r) => r.visit_id),
}

export type EvidenceKind = keyof typeof indices
export interface EvidenceRef {
  kind: EvidenceKind
  id: string
}
type EvidenceRow<K extends EvidenceKind> = ReturnType<(typeof indices)[K]['get']>

/** 查原表，传入 source 时仅返回此来源收录的行。到访的单方顺序和间隔请用 getVisits。 */
export function getEvidence<K extends EvidenceKind>(
  kind: K,
  id: string,
  source: Source = 'journalist',
): EvidenceRow<K> {
  const row = indices[kind].get(id)
  return (row && visible(row, source) ? row : undefined) as EvidenceRow<K>
}

/** 只统计委员参与关系，会议和行程日期不得互相推断。 */
export function getStances(q: Query): Stance[] {
  return db.stances.filter(
    (r) =>
      r.participant_type === 'member' &&
      visible(r, q.source) &&
      (!q.members || q.members.includes(r.participant)) &&
      (!q.topics || q.topics.includes(r.topic_id)) &&
      (!q.meetings || q.meetings.includes(r.meeting_no)),
  )
}

const visitsByTrip = new Map<string, Visit[]>()
for (const row of db.visits) {
  const group = visitsByTrip.get(row.trip_id)
  if (group) group.push(row)
  else visitsByTrip.set(row.trip_id, [row])
}

/** 先选行程，再筛到访边。默认保留无可见到访的行程，显式筛地点时要求至少一条匹配。 */
function* tripGroups(q: Query) {
  const ids = q.tripIds && new Set(q.tripIds)
  const places = q.places && new Set(q.places)
  for (const trip of db.trips) {
    if (!visible(trip, q.source) || (ids && !ids.has(trip.trip_id))) continue
    if (q.members && !q.members.includes(trip.person_id)) continue
    if (q.dateRange && (trip.date < q.dateRange[0] || trip.date > q.dateRange[1])) continue
    const rows = (visitsByTrip.get(trip.trip_id) ?? []).filter(
      (v) => visible(v, q.source) && (!places || places.has(v.place_id)),
    )
    if (!places || rows.length) yield { trip, rows }
  }
}

export type VisibleTrip = Trip & { visibleVisits: number }

/** visibleVisits 随来源和地点重新计算，原始 n_visits、跨度等仍为记者版字段。 */
export function getTrips(q: Query): VisibleTrip[] {
  return Array.from(tripGroups(q), ({ trip, rows }) => ({ ...trip, visibleVisits: rows.length }))
}

// 当地时间没有时区，按相同基准计算，避免浏览器时区和夏令时影响间隔。
export function millis(time: string) {
  return Date.parse(time.replace(' ', 'T') + 'Z')
}

/** 保留清洗表的时间顺序。筛选会改变组首和下一时刻，必须在筛选后的组上计算。 */
export function getVisits(q: Query): Visit[] {
  const result: Visit[] = []
  for (const { rows } of tripGroups(q)) {
    let previous: Visit | undefined
    rows.forEach((row, i) => {
      const first = previous?.time !== row.time
      if (first && previous) {
        previous.minutes_to_next = Math.floor((millis(row.time) - millis(previous.time)) / 60000)
      }
      const current = {
        ...row,
        seq: i + 1,
        time_group_first: first,
        tied_time: !first || rows[i + 1]?.time === row.time,
        minutes_to_next: null,
      }
      result.push(current)
      if (first) previous = current
    })
  }
  return result
}

const evidenceIds = {
  stance: (q: Query) => getStances(q).map((r) => r.stance_id),
  trip: (q: Query) => getTrips(q).map((r) => r.trip_id),
  visit: (q: Query) => getVisits(q).map((r) => r.visit_id),
}

/** 差集只比较同类记录 ID。固定比较对象时，两边应传相同的 tripIds。 */
export function diffIds(kind: keyof typeof evidenceIds, left: Query, right: Query) {
  const a = new Set(evidenceIds[kind](left))
  const b = new Set(evidenceIds[kind](right))
  return {
    leftOnly: [...a].filter((id) => !b.has(id)),
    common: [...a].filter((id) => b.has(id)),
    rightOnly: [...b].filter((id) => !a.has(id)),
  }
}

export interface Neighbor extends EvidenceRef {
  relation: string
  evidence: EvidenceRef
}

const adjacent = new Map<string, Neighbor[]>()
function connect(a: EvidenceRef, b: EvidenceRef, relation: string, evidence: EvidenceRef) {
  function link(from: EvidenceRef, to: EvidenceRef) {
    const key = from.kind + ':' + from.id
    const neighbors = adjacent.get(key) ?? []
    neighbors.push({ ...to, relation, evidence })
    adjacent.set(key, neighbors)
  }
  link(a, b)
  link(b, a)
  // 允许从记录详情回查关系两端。
  if (evidence !== a && evidence !== b) {
    link(evidence, a)
    link(evidence, b)
  }
}

for (const row of db.items) {
  const item = { kind: 'item', id: row.item_id } as const
  if (row.topic_id) connect(item, { kind: 'topic', id: row.topic_id }, 'topic', item)
  if (row.meeting_no != null)
    connect(item, { kind: 'meeting', id: 'Meeting_' + row.meeting_no }, 'part_of', item)
}
for (const row of db.item_links) {
  connect({ kind: 'item', id: row.discussion_id }, { kind: 'item', id: row.plan_id }, 'about', {
    kind: 'item_link',
    id: itemLinkId(row),
  })
}
for (const row of db.item_places) {
  connect({ kind: 'item', id: row.item_id }, { kind: 'place', id: row.place_id }, row.relation, {
    kind: 'item_place',
    id: itemPlaceId(row),
  })
}
for (const row of db.stances) {
  const item = { kind: 'item', id: row.item_id } as const
  const edge = { kind: 'stance', id: row.stance_id } as const
  if (row.participant_type === 'other_person') {
    // Sean 仅有参与边，没有独立的委员或组织记录。
    connect(item, edge, 'participant', edge)
  } else {
    connect(item, { kind: row.participant_type, id: row.participant }, 'participant', edge)
  }
}
for (const row of db.trips) {
  const trip = { kind: 'trip', id: row.trip_id } as const
  connect(trip, { kind: 'member', id: row.person_id }, 'traveler', trip)
}
for (const row of db.visits) {
  connect({ kind: 'trip', id: row.trip_id }, { kind: 'place', id: row.place_id }, 'visit', {
    kind: 'visit',
    id: row.visit_id,
  })
}

/** 按实际可见关系取一跳邻居。相同地点多次到访时每条边均有独立的 evidence。 */
export function getNeighbors(kind: EvidenceKind, id: string, source: Source = 'journalist'): Neighbor[] {
  if (!getEvidence(kind, id, source)) return []
  return (adjacent.get(kind + ':' + id) ?? []).filter(({ evidence }) =>
    getEvidence(evidence.kind, evidence.id, source),
  )
}
