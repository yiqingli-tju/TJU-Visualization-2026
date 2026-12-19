import { group } from 'd3'
import {
  basemap,
  db,
  getEvidence,
  getStances,
  getTrips,
  getVisits,
  millis,
  visible,
  type VisibleTrip,
} from '../../shared/data'
import type { Query, Source, Stance, Visit } from '../../shared/types'

/** 会议只按场次对齐。空场也保留位置，不借行程推断日期。 */
export function buildMeetings(q: Query) {
  const records = getStances(q)
  const plans = records.filter((r) => r.item_kind === 'plan')
  const distinct = (items: Stance[]) => new Set(items.map((r) => r.item_id)).size
  const dates: Record<number, string> = {}
  for (const m of db.meetings) if (m.date && visible(m, q.source)) dates[m.meeting_no] = m.date
  const rows = db.members
    .map((m) => m.person_id)
    .filter((name) => !q.members || q.members.includes(name))
    .map((name) => {
      const own = records.filter((r) => r.participant === name)
      const actions = own.filter((r) => r.item_kind === 'plan')
      const cells = db.meetings.map(({ meeting_no: no }) => {
        const items = own.filter((r) => r.meeting_no === no)
        const tasks = items.filter((r) => r.item_kind === 'plan')
        return {
          name,
          no,
          records: items,
          discussions: items.length - tasks.length,
          plans: tasks.length,
          distinctPlans: distinct(tasks),
          zero: items.filter((r) => r.sentiment === 0).length,
          unscored: items.filter((r) => r.sentiment === null).length,
        }
      })
      return {
        name,
        cells,
        stances: own.length,
        discussions: own.length - actions.length,
        plans: actions.length,
        distinctPlans: distinct(actions),
      }
    })
  return {
    records,
    rows,
    dates,
    discussions: records.length - plans.length,
    plans: plans.length,
    distinctPlans: distinct(plans),
  }
}
export type MeetingCell = ReturnType<typeof buildMeetings>['rows'][number]['cells'][number]

export type Journey = {
  trip: VisibleTrip
  visits: Visit[]
  groups: { time: string; visits: Visit[] }[]
  duration: number | null
  observed: number | null
  overnight: boolean | null
  overlapIds: string[]
}
export type Day = { name: string; date: string; visits: Visit[]; empty: Journey[]; journeys: Journey[] }

export function dayRange(a: string, b: string): [string, string] {
  return [(a < b ? a : b) + ' 00:00:00', (a < b ? b : a) + ' 23:59:59']
}

const oneDay = 86400000
const first = Math.min(...db.trips.map((t) => millis(t.date + ' 00:00:00')))
const last = Math.max(...db.visits.map((v) => millis(v.time.slice(0, 10) + ' 00:00:00')))
export const calendar = Array.from({ length: 1 + (last - first) / oneDay }, (_, i) =>
  new Date(first + i * oneDay).toISOString().slice(0, 10),
)

// 正北两侧各留 16°。角度以正北为零，顺时针递增，和 d3.arc 一致。
const gap = (16 * Math.PI) / 180
const step = (2 * (Math.PI - gap)) / calendar.length
export const dialAngle = (i: number) => gap + (i + 0.5) * step
export function dialIndex(x: number, y: number) {
  if (!x && !y) return null
  const theta = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)
  const i = Math.floor((theta - gap) / step)
  return i < 0 || i >= calendar.length ? null : i
}

/** 只对当前可见、同人的推断区间判断重叠，忽略点区间、只在端点相接的情况。 */
function overlap(journeys: Journey[]) {
  for (const rows of group(
    journeys.filter((j) => j.duration !== null && j.duration > 0),
    (j) => j.trip.person_id,
  ).values()) {
    rows.sort((a, b) => a.trip.start.localeCompare(b.trip.start))
    rows.forEach((a, i) => {
      for (let k = i + 1; k < rows.length && rows[k].trip.start < a.trip.end_inferred; k++) {
        a.overlapIds.push(rows[k].trip.trip_id)
        rows[k].overlapIds.push(a.trip.trip_id)
      }
    })
  }
}

export function buildTravel(q: Query) {
  const trips = getTrips(q)
  const visits = getVisits(q)
  const byTrip = group(visits, (v) => v.trip_id)
  const hasTime = q.source === 'journalist' && q.places === undefined
  const journeys: Journey[] = trips.map((trip) => {
    const stops = byTrip.get(trip.trip_id) ?? []
    return {
      trip,
      visits: stops,
      groups: Array.from(
        group(stops, (v) => v.time),
        ([time, visits]) => ({ time, visits }),
      ),
      duration: hasTime ? trip.duration_min : null,
      observed: hasTime ? trip.observed_span_min : null,
      overnight: hasTime ? trip.overnight : null,
      overlapIds: [],
    }
  })
  if (hasTime) overlap(journeys)
  const byId = new Map(journeys.map((j) => [j.trip.trip_id, j]))
  // 时间线按到访的实际日历日定位。只有缺少到访的行程才用开始日绘制空标记。
  const slots = new Map<string, Day>()
  function day(j: Journey, date: string) {
    const name = j.trip.person_id
    const key = name + '|' + date
    if (!slots.has(key)) slots.set(key, { name, date, visits: [], empty: [], journeys: [] })
    const d = slots.get(key)!
    if (!d.journeys.includes(j)) d.journeys.push(j)
    return d
  }
  for (const j of journeys) {
    if (!j.visits.length) day(j, j.trip.date).empty.push(j)
    for (const v of j.visits) day(j, v.time.slice(0, 10)).visits.push(v)
  }
  return { journeys, byId, visits, days: [...slots.values()], hasTime }
}
export type Travel = ReturnType<typeof buildTravel>

export type Reference = Exclude<Source, 'journalist'>
/** 先固定基准来源中的行程 ID，后比较到访边。不能把新增行程的地点算作已有行程补证。 */
export function compareTrips(q: Query, against: Reference) {
  const base = { ...q, source: against, missingFrom: undefined }
  const before = buildTravel(base)
  // 已锁定的行程在基准方可能没有筛中地点。先比较行程身份，再分别筛两边的到访。
  const tripIds =
    base.places && base.tripIds
      ? getTrips({ ...base, places: undefined }).map((t) => t.trip_id)
      : before.journeys.map((j) => j.trip.trip_id)
  const after = buildTravel({ ...base, source: 'journalist', tripIds })
  const seen = new Set(before.visits.map((v) => v.visit_id))
  const extra = after.visits.filter((v) => !seen.has(v.visit_id))
  const recovered = after.journeys.filter(
    (j) => j.visits.length && !before.byId.get(j.trip.trip_id)?.visits.length,
  )
  return { before, after, extra, recovered }
}

export type GeoPoint = {
  id: string
  name: string
  lon: number
  lat: number
  visits: Visit[]
  placeIds: string[]
}
export type CityPair = { a: string; b: string; ids: string[] }

/** 排名只改变笔画，不改变样本。阈值处的并列城市对同时保留。 */
export function featuredLinks(links: CityPair[], take = 3) {
  if (take < 1 || !links.length) return []
  const ordered = [...links].sort((x, y) => y.ids.length - x.ids.length)
  const threshold = ordered[Math.min(take, ordered.length) - 1].ids.length
  return ordered.filter((link) => link.ids.length >= threshold)
}

export type CoverageKind = 'none' | 'partial' | 'equal'
/** 行程已按基准方 ID 固定。逐人在一个有序行中展示，格宽不编码时间。 */
export function coverageBands(comparison: ReturnType<typeof compareTrips>) {
  const { before, after } = comparison
  const bands = group(after.journeys, (j) => j.trip.person_id)
  return [...bands]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, journeys]) => {
      const counts = { none: 0, partial: 0, equal: 0 }
      const items = [...journeys]
        .sort((a, b) => a.trip.start.localeCompare(b.trip.start))
        .map((journey) => {
          const { trip_id: id, start } = journey.trip
          const base = before.byId.get(id)?.visits.length ?? 0
          const total = journey.visits.length
          const kind: CoverageKind = base === total ? 'equal' : base === 0 ? 'none' : 'partial'
          counts[kind]++
          return { id, start, kind, before: base, after: total, journey }
        })
      return { name, items, counts }
    })
}
const centers = new Map(
  basemap.features.flatMap((f) =>
    f.properties.kind === 'city' && f.geometry.type === 'Point'
      ? [[f.properties.name, f.geometry.coordinates] as const]
      : [],
  ),
)

/** 城市只用于空间聚合。连线数的是同时到过两地的行程，每趟在一个城市对中最多记一次。 */
export function geography(visits: Visit[]) {
  const places: GeoPoint[] = []
  const cities: GeoPoint[] = []
  const byCity = new Map<string, Visit[]>()
  const tripCities = new Map<string, Set<string>>()
  for (const [id, rows] of group(visits, (v) => v.place_id)) {
    const p = getEvidence('place', id)
    if (!p || p.lat === null || p.lon === null) continue
    places.push({ id, name: p.name, visits: rows, lon: p.lon, lat: p.lat, placeIds: [id] })
    const city = p.nearest_city
    if (!city || !centers.has(city)) continue
    if (!byCity.has(city)) byCity.set(city, [])
    byCity.get(city)!.push(...rows)
    for (const v of rows) {
      if (!tripCities.has(v.trip_id)) tripCities.set(v.trip_id, new Set())
      tripCities.get(v.trip_id)!.add(city)
    }
  }
  for (const [id, rows] of byCity) {
    const [lon, lat] = centers.get(id)!
    cities.push({ id, name: id, visits: rows, lon, lat, placeIds: [...new Set(rows.map((v) => v.place_id))] })
  }
  const pairs = new Map<string, CityPair>()
  for (const [tripId, names] of tripCities) {
    const ordered = [...names].sort()
    ordered.forEach((a, i) => {
      for (const b of ordered.slice(i + 1)) {
        const k = a + '|' + b
        if (!pairs.has(k)) pairs.set(k, { a, b, ids: [] })
        pairs.get(k)!.ids.push(tripId)
      }
    })
  }
  return { cities, places, links: [...pairs.values()].sort((a, b) => a.ids.length - b.ids.length) }
}
export type Geography = ReturnType<typeof geography>

export type Bubble = { id: string; x: number; y: number; r: number }
// 在屏幕坐标上避让符号，地图原坐标由引线保留。只用半径和 ID 排序，悬停与高亮不改变布局。
export function placeSymbols(points: Bubble[], width: number, height: number) {
  const result = new Map<string, Bubble>()
  const placed: Bubble[] = []
  for (const p of [...points].sort((a, b) => b.r - a.r || a.id.localeCompare(b.id))) {
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue
    let target = p
    for (let step = 0; step < 720; step++) {
      const d = 3.2 * Math.sqrt(step)
      const angle = step * 2.39996323
      const x = p.x + Math.cos(angle) * d,
        y = p.y + Math.sin(angle) * d
      if (x < p.r + 2 || x > width - p.r - 2 || y < p.r + 2 || y > height - p.r - 2) continue
      if (placed.some((b) => (b.x - x) ** 2 + (b.y - y) ** 2 < (b.r + p.r + 2.5) ** 2)) continue
      target = { ...p, x, y }
      break
    }
    placed.push(target)
    result.set(p.id, target)
  }
  return result
}
