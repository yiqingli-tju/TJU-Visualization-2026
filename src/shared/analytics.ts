import { getStances, getTrips, getVisits, millis } from './data'
import type { Query, Stance } from './types'

export interface ScoreOptions {
  weighting: 'record' | 'meeting'
  excludeHousing: boolean
}

export interface SectorScore {
  mean: number | null
  count: number
  groups: number
  ids: string[]
}

export interface Score {
  gap: number | null
  tourism: SectorScore
  fishing: SectorScore
  ids: string[]
  mixed: number
  unlabelled: number
  missingSentiment: number
  excludedHousing: number
}

// 合并两方或补回记录时，同一源边只能进入分母一次。
function memberRows(rows: readonly Stance[]) {
  return [
    ...new Map(rows.filter((r) => r.participant_type === 'member').map((r) => [r.stance_id, r])).values(),
  ]
}

function sectorScore(
  rows: readonly Stance[],
  sector: 'tourism' | 'fishing',
  options: ScoreOptions,
): SectorScore {
  const groups = new Map<string, { sum: number; count: number }>()
  const ids: string[] = []
  for (const row of rows) {
    if (row.sector !== sector || row.sentiment === null) continue
    if (options.excludeHousing && row.topic_affordable_housing) continue
    ids.push(row.stance_id)
    // 两个行业分别计算，同一委员同场的两种行业不会相互抵消。
    const key =
      options.weighting === 'record' ? row.stance_id : JSON.stringify([row.participant, row.meeting_no])
    const group = groups.get(key) ?? { sum: 0, count: 0 }
    group.sum += row.sentiment
    group.count++
    groups.set(key, group)
  }
  let sum = 0
  for (const group of groups.values()) sum += group.sum / group.count
  return { mean: groups.size ? sum / groups.size : null, count: ids.length, groups: groups.size, ids }
}

/** 分差为旅游均分减渔业均分。缺分是独立标记，可能同时缺行业标签。 */
export function score(rows: readonly Stance[], options: ScoreOptions): Score {
  const members = memberRows(rows)
  const tourism = sectorScore(members, 'tourism', options)
  const fishing = sectorScore(members, 'fishing', options)
  return {
    gap: tourism.mean === null || fishing.mean === null ? null : tourism.mean - fishing.mean,
    tourism,
    fishing,
    ids: [...tourism.ids, ...fishing.ids],
    mixed: members.filter((r) => r.sector === 'mixed').length,
    unlabelled: members.filter((r) => r.sector === 'unlabelled').length,
    missingSentiment: members.filter((r) => r.sentiment === null).length,
    excludedHousing: options.excludeHousing ? members.filter((r) => r.topic_affordable_housing).length : 0,
  }
}

/** 假设名单始终取自记者版，避免用某方的可见性误删换入者。 */
export function simulate(
  members: readonly string[],
  options: ScoreOptions,
  filters: Pick<Query, 'meetings' | 'topics'> = {},
): Score {
  return score(getStances({ ...filters, source: 'journalist', members }), options)
}

export interface Activity {
  stances: number
  meetings: number
  discussions: number
  plans: number
  distinctPlans: number
  trips: number
  visits: number
  tripsWithVisits: number
  distinctPlaces: number
  coveredMinutes: number | null
  observedMinutes: number | null
}

type Interval = { person: string; start: number; end: number }

/** 每人分别合并 [start, end) 区间，保留秒精度到最后一步。 */
function mergedMinutes(intervals: Interval[]) {
  const coveredUntil = new Map<string, number>()
  let elapsed = 0
  for (const { person, start, end } of intervals.sort((a, b) => a.start - b.start)) {
    const from = Math.max(start, coveredUntil.get(person) ?? start)
    if (end > from) {
      elapsed += end - from
      coveredUntil.set(person, end)
    }
  }
  return Math.floor(elapsed / 60_000)
}

/** 议题和会议仅限定表态，行程 ID 和日期仅限定出行。地点筛选不外推全天出行时间。 */
export function activity(query: Query): Activity {
  const rows = getStances(query)
  const plans = rows.filter((r) => r.item_kind === 'plan')
  const trips = getTrips(query)
  const visits = getVisits(query)
  const observed = new Map<string, Interval>()
  for (const v of visits) {
    const time = millis(v.time)
    const interval = observed.get(v.trip_id)
    if (interval) {
      interval.start = Math.min(interval.start, time)
      interval.end = Math.max(interval.end, time)
    } else {
      observed.set(v.trip_id, { person: v.person_id, start: time, end: time })
    }
  }
  // 推断终点使用记者版到访。避免将此信息泄漏到较小的来源样本中。
  const showCoverage = query.source === 'journalist' && query.places === undefined
  return {
    stances: rows.length,
    meetings: new Set(rows.map((r) => r.meeting_no)).size,
    discussions: rows.filter((r) => r.item_kind === 'discussion').length,
    plans: plans.length,
    distinctPlans: new Set(plans.map((r) => r.item_id)).size,
    trips: trips.length,
    visits: visits.length,
    tripsWithVisits: observed.size,
    distinctPlaces: new Set(visits.map((v) => v.place_id)).size,
    coveredMinutes: showCoverage
      ? mergedMinutes(
          trips.map((t) => ({
            person: t.person_id,
            start: millis(t.start),
            end: millis(t.end_inferred),
          })),
        )
      : null,
    observedMinutes: showCoverage ? mergedMinutes([...observed.values()]) : null,
  }
}

const stopWords = new Set(
  'about a also an and are as at be but by can could do for from have he if in is it of on or that the they to who will with would'.split(
    ' ',
  ),
)

function rankText(index: Map<string, string[]>) {
  return [...index]
    .map(([text, ids]) => ({ text, count: ids.length, ids }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'en'))
}

/** 逐字合并相同理由；英文词频按含该词的参与记录数统计，同一记录内重复只计一次。 */
export function reasons(rows: readonly Stance[]) {
  const phrases = new Map<string, string[]>()
  const words = new Map<string, string[]>()
  const members = memberRows(rows)
  let missing = 0
  for (const row of members) {
    const text = row.reason?.trim()
    if (!text) {
      missing++
      continue
    }
    if (!phrases.has(text)) phrases.set(text, [])
    phrases.get(text)!.push(row.stance_id)
    for (const word of new Set(text.toLowerCase().match(/[a-z]+/g))) {
      if (word.length < 2 || stopWords.has(word)) continue
      if (!words.has(word)) words.set(word, [])
      words.get(word)!.push(row.stance_id)
    }
  }
  return {
    count: members.length - missing,
    missing,
    distinct: phrases.size,
    phrases: rankText(phrases),
    words: rankText(words),
  }
}
