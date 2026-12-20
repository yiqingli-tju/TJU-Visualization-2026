import bundle from '../../data/clean/mc2_clean.json'
import basemapJson from '../../data/clean/basemap.json'
import type {
  Basemap,
  Database,
  ItemLink,
  ItemPlace,
  Query,
  Source,
  SourceFlags,
  Stance,
  Trip,
  Visit,
} from './types'

/** 记者版主表，含记者版补全的属性。整表只读，单方统计优先使用下面的查询函数。 */
export const db = bundle as Database
for (const rows of Object.values(db)) {
  rows.forEach(Object.freeze)
  Object.freeze(rows)
}
Object.freeze(db)

/** 地图底图。不属于记者版记录，没有来源标记，所有视图共用同一份几何。 */
export const basemap = basemapJson as Basemap
basemap.features.forEach(Object.freeze)
Object.freeze(basemap)

/** 有坐标地点的范围 [西, 南, 东, 北]，用于把地图缩放到委员实际活动的区域。 */
export const placeExtent = ((): [number, number, number, number] => {
  const pts = db.places.filter((p) => p.lon !== null && p.lat !== null)
  const lons = pts.map((p) => p.lon!)
  const lats = pts.map((p) => p.lat!)
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
})()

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
  return db.stances.filter((r) => r.participant_type === 'member' && stanceInScope(r, q))
}

/** 同一事项的全部参与关系，含组织和非委员。不得传入个人评分的分母。 */
export function getParticipants(itemId: string, source: Source = 'journalist'): Stance[] {
  return db.stances.filter((r) => r.item_id === itemId && visible(r, source))
}

export function hasOrganization(stanceId: string) {
  const row = getEvidence('stance', stanceId)
  return !!row && getParticipants(row.item_id).some((r) => r.participant_type === 'organization')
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
    if (q.missingFrom && visible(trip, q.missingFrom)) continue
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

/** 可被高亮的对象类型。关系表 item_link、item_place 只作证据，不单独高亮。 */
export const selectableKinds = [
  'member',
  'organization',
  'meeting',
  'topic',
  'item',
  'stance',
  'place',
  'trip',
  'visit',
] as const
export const selectableCount = selectableKinds.reduce((sum, kind) => sum + indices[kind].size, 0)
export type SelectableKind = (typeof selectableKinds)[number]
export interface SelectRef {
  kind: SelectableKind
  id: string
}

/** 已有的数组限制与单个值取交集；未限制时只取这个值。 */
function narrow<T>(given: readonly T[] | undefined, want: T): T[] {
  return given ? given.filter((x) => x === want) : [want]
}
const toQuery = (scope: Source | Query): Query => (typeof scope === 'string' ? { source: scope } : scope)
const meetingNo = (id: string) => Number(id.split('_')[1])

/** 表态是否落在范围内。会议与议题筛选对所有参与者生效，委员筛选只限制委员本人。 */
function stanceInScope(r: Stance, q: Query) {
  return (
    visible(r, q.source) &&
    (!q.missingFrom || !visible(r, q.missingFrom)) &&
    (!q.topics || q.topics.includes(r.topic_id)) &&
    (!q.meetings || q.meetings.includes(r.meeting_no)) &&
    (r.participant_type !== 'member' || !q.members || q.members.includes(r.participant))
  )
}

/** 节点类对象（委员、议题、会议、地点等）是否在范围内：来源可见且不被对应筛选排除。 */
function nodeInScope(kind: SelectableKind, id: string, q: Query) {
  if (!getEvidence(kind, id, q.source)) return false
  switch (kind) {
    case 'member':
      return !q.members || q.members.includes(id)
    case 'topic':
      return !q.topics || q.topics.includes(id)
    case 'meeting':
      return !q.meetings || q.meetings.includes(meetingNo(id))
    case 'place':
      return !q.places || q.places.includes(id)
    case 'item': {
      const it = getEvidence('item', id, q.source)!
      return (
        (!q.topics || (it.topic_id !== null && q.topics.includes(it.topic_id))) &&
        (!q.meetings || (it.meeting_no !== null && q.meetings.includes(it.meeting_no)))
      )
    }
    default:
      return true
  }
}

/**
 * 对象是否在当前分析范围内：来源可见，并满足锁定行程和筛选条件。
 * 行程、到访、表态按完整条件判断；委员、议题、会议、地点按对应的筛选维度判断。
 */
export function inScope(ref: SelectRef, scope: Source | Query = 'journalist'): boolean {
  const q = toQuery(scope)
  switch (ref.kind) {
    case 'trip':
      return getTrips({ ...q, tripIds: narrow(q.tripIds, ref.id) }).length > 0
    case 'visit': {
      const v = getEvidence('visit', ref.id, q.source)
      return (
        !!v && getVisits({ ...q, tripIds: narrow(q.tripIds, v.trip_id) }).some((x) => x.visit_id === ref.id)
      )
    }
    case 'stance': {
      const r = getEvidence('stance', ref.id, q.source)
      return !!r && stanceInScope(r, q)
    }
    default:
      return nodeInScope(ref.kind, ref.id, q)
  }
}

/**
 * 按业务语义展开一个对象的相关对象，供跨视图高亮使用。
 * 与 getNeighbors 不同，这里会穿过行程、表态等中间记录，例如地点 → 到访 → 行程 → 委员，
 * 这样地图上点一个地点，委员表也能亮起去过这里的人。
 * scope 可以只给来源，也可以给完整的 Query：锁定行程、委员、议题、场次、地点和日期都会限制展开结果，
 * 不会标出当前分析范围以外的记录。对象本身不在范围内时返回空数组；结果不含对象本身。
 */
export function relatedRefs(ref: SelectRef, scope: Source | Query = 'journalist'): SelectRef[] {
  const q = toQuery(scope)
  const source = q.source
  if (!inScope(ref, q)) return []
  const out = new Map<string, SelectRef>()
  const add = (kind: SelectableKind, id: string | number | null | undefined) => {
    if (id === null || id === undefined || id === '') return
    const key = kind + ':' + id
    if (key !== ref.kind + ':' + ref.id && nodeInScope(kind, String(id), q))
      out.set(key, { kind, id: String(id) })
  }
  // 以下记录都由带范围的查询取得，已在范围内，只需按节点规则过滤它们连到的委员、议题等。
  const fromStances = (rows: Stance[]) => {
    for (const r of rows) {
      out.set('stance:' + r.stance_id, { kind: 'stance', id: r.stance_id })
      if (r.participant_type !== 'other_person')
        add(r.participant_type === 'organization' ? 'organization' : 'member', r.participant)
      add('item', r.item_id)
      add('topic', r.topic_id)
      add('meeting', 'Meeting_' + r.meeting_no)
    }
  }
  const fromVisits = (rows: Visit[]) => {
    for (const v of rows) {
      out.set('visit:' + v.visit_id, { kind: 'visit', id: v.visit_id })
      out.set('trip:' + v.trip_id, { kind: 'trip', id: v.trip_id })
      add('place', v.place_id)
      add('member', v.person_id)
    }
  }
  const stancesWhere = (keep: (r: Stance) => boolean) =>
    db.stances.filter((r) => keep(r) && stanceInScope(r, q))
  const itemsWhere = (keep: (r: (typeof db.items)[number]) => boolean) => {
    for (const it of db.items) if (keep(it)) add('item', it.item_id)
  }
  switch (ref.kind) {
    case 'member': {
      const mq = { ...q, members: narrow(q.members, ref.id) }
      fromStances(stancesWhere((r) => r.participant === ref.id))
      for (const t of getTrips(mq)) out.set('trip:' + t.trip_id, { kind: 'trip', id: t.trip_id })
      fromVisits(getVisits(mq))
      break
    }
    case 'organization':
      fromStances(stancesWhere((r) => r.participant === ref.id))
      break
    case 'meeting': {
      const no = meetingNo(ref.id)
      itemsWhere((it) => it.meeting_no === no)
      fromStances(stancesWhere((r) => r.meeting_no === no))
      break
    }
    case 'topic':
      itemsWhere((it) => it.topic_id === ref.id)
      fromStances(stancesWhere((r) => r.topic_id === ref.id))
      break
    case 'item': {
      const it = getEvidence('item', ref.id, source)!
      add('topic', it.topic_id)
      if (it.meeting_no != null) add('meeting', 'Meeting_' + it.meeting_no)
      fromStances(stancesWhere((r) => r.item_id === ref.id))
      for (const l of db.item_links) {
        if (!visible(l, source)) continue
        if (l.discussion_id === ref.id) add('item', l.plan_id)
        if (l.plan_id === ref.id) add('item', l.discussion_id)
      }
      for (const p of db.item_places) if (p.item_id === ref.id && visible(p, source)) add('place', p.place_id)
      break
    }
    case 'stance':
      fromStances([getEvidence('stance', ref.id, source)!])
      out.delete('stance:' + ref.id)
      break
    case 'place':
      fromVisits(getVisits({ ...q, places: narrow(q.places, ref.id) }))
      for (const p of db.item_places) if (p.place_id === ref.id && visible(p, source)) add('item', p.item_id)
      break
    case 'trip':
      add('member', getEvidence('trip', ref.id, source)!.person_id)
      fromVisits(getVisits({ ...q, tripIds: narrow(q.tripIds, ref.id) }))
      out.delete('trip:' + ref.id)
      break
    case 'visit': {
      const v = getEvidence('visit', ref.id, source)!
      out.set('trip:' + v.trip_id, { kind: 'trip', id: v.trip_id })
      add('place', v.place_id)
      add('member', v.person_id)
      break
    }
  }
  return [...out.values()]
}

/** 按实际可见关系取一跳邻居。相同地点多次到访时每条边均有独立的 evidence。 */
export function getNeighbors(kind: EvidenceKind, id: string, source: Source = 'journalist'): Neighbor[] {
  if (!getEvidence(kind, id, source)) return []
  return (adjacent.get(kind + ':' + id) ?? []).filter(({ evidence }) =>
    getEvidence(evidence.kind, evidence.id, source),
  )
}
