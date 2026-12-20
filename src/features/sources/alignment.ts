import { db, getStances, getVisits, getTrips, getEvidence, millis } from '../../shared/data'
import { sectorName, zoneName, topicName, shortName, signed } from '../../shared/labels'
import type { Query, Source } from '../../shared/types'

export const activityNames = { stance: '委员参与', trip: '行程', visit: '到访' }
export type Unit = keyof typeof activityNames
export const patterns = ['11', '10', '01', '00'] as const
export type Pattern = (typeof patterns)[number]
export const patternName: Record<Pattern, string> = {
  '11': '双方共有',
  '10': '仅旅游方',
  '01': '仅渔业方',
  '00': '两方均缺',
}
export const rowTitles = ['旅游方', '渔业方', '记者版']
export function includesSource(key: Pattern): boolean[] {
  return [key[0] === '1', key[1] === '1', true]
}
const categories = {
  stance: { tourism: sectorName.tourism, fishing: sectorName.fishing, mixed: '混合', unlabelled: '未标注' },
  trip: { day: '当日', overnight: '跨夜' },
  visit: {
    government: zoneName.government,
    connector: zoneName.connector,
    tourism: zoneName.tourism,
    commercial: zoneName.commercial,
    other: '其他',
  },
}
const DAY = 86400000
export const firstDay = Math.min(...db.trips.map((t) => millis(t.date)))
export const lastDay = Math.max(...db.visits.map((v) => millis(v.time.slice(0, 10))))
const week = (date: string) => Math.floor((millis(date.slice(0, 10)) - firstDay) / (DAY * 7))
const monthDay = (day: number) => new Date(day).toISOString().slice(5, 10).replace('-', '/')
export type Aligned = {
  id: string
  record: string
  name: string
  category: string
  bin: number
  date?: string
  corrected?: boolean
  stamp: string
  title: string
  info: string
  quote: string | null
  group: Pattern
}
type Input = Omit<Aligned, 'group'>
const labels = (kind: Unit) => Object.entries(categories[kind]).map(([id, label]) => ({ id, label }))
function list(q: Query, kind: Unit): Input[] {
  if (kind === 'stance')
    return getStances(q).map((r) => ({
      id: r.stance_id,
      record: r.stance_id,
      name: r.participant,
      category: r.sector,
      bin: r.meeting_no - 1,
      stamp: '第 ' + r.meeting_no + ' 场',
      title: topicName[r.topic_id],
      info:
        (r.item_kind === 'plan' ? '计划' : '讨论') +
        ' · ' +
        sectorName[r.sector] +
        ' · ' +
        (r.sentiment === null ? '未评分' : signed(r.sentiment, 2)),
      quote: r.reason,
    }))
  if (kind === 'trip')
    return getTrips(q).map((t) => ({
      id: t.trip_id,
      record: t.trip_id,
      name: t.person_id,
      category: t.overnight ? 'overnight' : 'day',
      bin: week(t.date),
      date: t.date,
      corrected: t.year_fixed,
      stamp: t.start.slice(5, 16),
      title: t.trip_id,
      info: (t.overnight ? '推断跨夜' : '当日') + ' · 记者版当前可见 ' + t.visibleVisits + ' 条到访',
      quote: null,
    }))
  return getVisits(q).map((v) => ({
    id: v.visit_id,
    record: v.trip_id,
    name: v.person_id,
    category: v.zone && Object.hasOwn(categories.visit, v.zone) ? v.zone : 'other',
    bin: week(v.time),
    date: v.time.slice(0, 10),
    corrected: v.year_fixed,
    stamp: v.time.slice(5, 16),
    title: getEvidence('place', v.place_id)?.name ?? v.place_id,
    info: v.trip_id + ' · ' + (zoneName[v.zone ?? ''] ?? '未知区域') + (v.tied_time ? ' · 同刻多地' : ''),
    quote: null,
  }))
}
function ids(q: Query, kind: Unit, source: Source) {
  const scope = { ...q, source }
  return new Set(
    kind === 'stance'
      ? getStances(scope).map((r) => r.stance_id)
      : kind === 'trip'
        ? getTrips(scope).map((t) => t.trip_id)
        : getVisits(scope).map((v) => v.visit_id),
  )
}
// 一列始终代表同一条关系或同一行程。用来源内的查询判断可见性，
// 不能沿用记者版 n_visits，也不能根据人员节点推断有没有参与边。
export function alignment(q: Query, kind: Unit) {
  const ref: Query = { ...q, source: 'journalist', missingFrom: undefined }
  const t = ids(ref, kind, 'TROUT'),
    f = ids(ref, kind, 'FILAH')
  const rows: Aligned[] = list(ref, kind)
    .map((r) => ({
      ...r,
      group: t.has(r.id)
        ? f.has(r.id)
          ? ('11' as const)
          : ('10' as const)
        : f.has(r.id)
          ? ('01' as const)
          : ('00' as const),
    }))
    .sort((a, b) => a.bin - b.bin || a.stamp.localeCompare(b.stamp) || a.id.localeCompare(b.id))
  const palette = labels(kind)
  const n =
    kind === 'stance'
      ? Math.max(...db.meetings.map((m) => m.meeting_no))
      : Math.floor((lastDay - firstDay) / (7 * DAY)) + 1
  const periods = Array.from({ length: n }, (_, i) => {
    const day = firstDay + i * 7 * DAY
    return {
      id: i,
      title:
        kind === 'stance'
          ? '第 ' + (i + 1) + ' 场'
          : monthDay(day) + ' – ' + monthDay(Math.min(day + 6 * DAY, lastDay)),
      short: kind === 'stance' ? String(i + 1) : monthDay(day),
      rows: rows.filter((r) => r.bin === i),
    }
  })
  const groups = patterns.map((key) => {
    const subset = rows.filter((r) => r.group === key)
    const bands = palette.map((p) => ({ ...p, count: subset.filter((r) => r.category === p.id).length }))
    const bins = periods.map((p) => ({ ...p, rows: p.rows.filter((r) => r.group === key) }))
    return { key, name: patternName[key], flags: includesSource(key), rows: subset, bands, bins }
  })
  const largest = Math.max(1, ...groups.map((g) => g.rows.length))
  const peak = Math.max(1, ...groups.flatMap((g) => g.bins.map((x) => x.rows.length)))
  return { kind, groups, rows, palette, periods, largest, peak, totals: [t.size, f.size, rows.length] }
}

export function shortEvent(x: Aligned) {
  return [x.stamp, shortName(x.name), x.title, x.info].join(' · ')
}
