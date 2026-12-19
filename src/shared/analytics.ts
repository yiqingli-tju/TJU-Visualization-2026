import { getStances, getTrips, getVisits, millis } from './data'
import type { Query, Stance } from './types'

/**
 * 统计口径。四个维度都是分析者的选择，没有唯一正确答案，见 multiverse。
 * seafood 与 memberEqual 可省略，省略时等于 'exclude' 与 false，即原有默认口径。
 */
export interface ScoreOptions {
  /** record：每条参与关系等权；meeting：同人、同场、同行业先求均值，再让各组等权。 */
  weighting: 'record' | 'meeting'
  /** 可负担住房议题被标为渔船行业，理由多涉及住房与旅游短租。true 时两个行业都不计入。 */
  excludeHousing: boolean
  /** 海鲜节同时标注旅游与小渔船。exclude 单列为混合不计入；both 同一条同时计入两个行业。 */
  seafood?: 'exclude' | 'both'
  /** true 时先求每位委员各行业均值，只保留两行业都有有效值的委员，再对个人分差等权平均。 */
  memberEqual?: boolean
}
export type FullScoreOptions = Required<ScoreOptions>
export const defaultScoreOptions: FullScoreOptions = {
  weighting: 'record',
  excludeHousing: false,
  seafood: 'exclude',
  memberEqual: false,
}

export interface SectorScore {
  mean: number | null
  count: number
  /** 计权组数。memberEqual 时为纳入的委员人数。 */
  groups: number
  ids: string[]
}

export interface Score {
  gap: number | null
  tourism: SectorScore
  fishing: SectorScore
  /** 纳入分差的参与关系，去重后按旅游、渔业顺序排列。 */
  ids: string[]
  /** 两个行业都有有效值的委员。memberEqual 时只有这些人进入分差。 */
  comparable: string[]
  mixed: number
  unlabelled: number
  missingSentiment: number
  excludedHousing: number
  /** seafood 为 both 时同时计入两个行业的海鲜节记录数。 */
  seafoodBoth: number
  /** 每位委员在当前口径下可计入两个行业的记录数，未经 memberEqual 过滤。用于说明谁实际参与了计算。 */
  byMember: Record<string, { tourism: number; fishing: number }>
}

// 合并两方或补回记录时，同一源边只能进入分母一次。
function memberRows(rows: readonly Stance[]) {
  return [
    ...new Map(rows.filter((r) => r.participant_type === 'member').map((r) => [r.stance_id, r])).values(),
  ]
}

function inSector(row: Stance, sector: 'tourism' | 'fishing', o: FullScoreOptions) {
  if (row.sentiment === null) return false
  if (o.excludeHousing && row.topic_affordable_housing) return false
  if (row.sector === sector) return true
  return o.seafood === 'both' && row.sector === 'mixed' && row.topic_seafood_festival
}

type Group = { person: string; sum: number; count: number }
function collect(rows: readonly Stance[], sector: 'tourism' | 'fishing', o: FullScoreOptions) {
  const groups = new Map<string, Group>()
  const records: { id: string; person: string }[] = []
  for (const row of rows) {
    if (!inSector(row, sector, o)) continue
    records.push({ id: row.stance_id, person: row.participant })
    // 两个行业分别计算，同一委员同场的两种行业不会相互抵消。
    const key = o.weighting === 'record' ? row.stance_id : JSON.stringify([row.participant, row.meeting_no])
    const group = groups.get(key) ?? { person: row.participant, sum: 0, count: 0 }
    group.sum += row.sentiment!
    group.count++
    groups.set(key, group)
  }
  return { groups: [...groups.values()], records }
}

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

function personMeans(groups: Group[]) {
  const byPerson = new Map<string, number[]>()
  for (const g of groups) byPerson.set(g.person, [...(byPerson.get(g.person) ?? []), g.sum / g.count])
  return new Map([...byPerson].map(([p, means]) => [p, average(means)!]))
}

/** 分差为旅游均分减渔业均分。缺分是独立标记，可能同时缺行业标签。 */
export function score(rows: readonly Stance[], options: ScoreOptions): Score {
  const o: FullScoreOptions = { ...defaultScoreOptions, ...options }
  const members = memberRows(rows)
  const t = collect(members, 'tourism', o)
  const f = collect(members, 'fishing', o)
  const tp = personMeans(t.groups)
  const fp = personMeans(f.groups)
  const comparable = [...tp.keys()].filter((p) => fp.has(p)).sort()

  let tourism: SectorScore
  let fishing: SectorScore
  if (o.memberEqual) {
    const keep = new Set(comparable)
    const side = (means: Map<string, number>, records: typeof t.records): SectorScore => {
      const ids = records.filter((r) => keep.has(r.person)).map((r) => r.id)
      return {
        mean: average(comparable.map((p) => means.get(p)!)),
        count: ids.length,
        groups: keep.size,
        ids,
      }
    }
    tourism = side(tp, t.records)
    fishing = side(fp, f.records)
  } else {
    const side = (c: typeof t): SectorScore => ({
      mean: average(c.groups.map((g) => g.sum / g.count)),
      count: c.records.length,
      groups: c.groups.length,
      ids: c.records.map((r) => r.id),
    })
    tourism = side(t)
    fishing = side(f)
  }
  const byMember: Score['byMember'] = {}
  for (const [side, c] of [
    ['tourism', t],
    ['fishing', f],
  ] as const)
    for (const r of c.records) (byMember[r.person] ??= { tourism: 0, fishing: 0 })[side]++
  return {
    gap: tourism.mean === null || fishing.mean === null ? null : tourism.mean - fishing.mean,
    tourism,
    fishing,
    ids: [...new Set([...tourism.ids, ...fishing.ids])],
    comparable,
    byMember,
    mixed: members.filter((r) => r.sector === 'mixed').length,
    unlabelled: members.filter((r) => r.sector === 'unlabelled').length,
    missingSentiment: members.filter((r) => r.sentiment === null).length,
    excludedHousing: o.excludeHousing ? members.filter((r) => r.topic_affordable_housing).length : 0,
    seafoodBoth:
      o.seafood === 'both'
        ? members.filter(
            (r) =>
              r.sector === 'mixed' &&
              r.topic_seafood_festival &&
              r.sentiment !== null &&
              !(o.excludeHousing && r.topic_affordable_housing),
          ).length
        : 0,
  }
}

export type ComparisonIssue = 'empty' | 'no-tourism' | 'no-fishing' | 'unpaired'

/** 等权时两侧最终计数都可能是 0，须用配对前的有效记录区分缺数据和缺配对。 */
export function comparisonIssue(result: Score): ComparisonIssue | null {
  if (result.gap !== null) return null
  const rows = Object.values(result.byMember)
  if (!rows.length) return 'empty'
  if (!rows.some((r) => r.tourism > 0)) return 'no-tourism'
  if (!rows.some((r) => r.fishing > 0)) return 'no-fishing'
  return 'unpaired'
}

export interface Participation {
  name: string
  tourism: number
  fishing: number
  /** 是否有记录进入分差。 */
  included: boolean
  /** 未计入或只计入一侧的原因。 */
  note: string | null
}

/**
 * 说明名单里每个人实际如何参与了分差：计入几条、是否被排除及原因。
 * 例如每位委员等权时，缺少某一行业单独评分的委员不进入计算，分差可能只代表其中一人。
 */
export function participation(
  result: Score,
  roster: readonly string[],
  memberEqual: boolean,
): Participation[] {
  return roster.map((name) => {
    const c = result.byMember[name] ?? { tourism: 0, fishing: 0 }
    if (!c.tourism && !c.fishing) return { name, ...c, included: false, note: '没有可计入的单行业有效评分' }
    if (memberEqual && (!c.tourism || !c.fishing))
      return {
        name,
        ...c,
        included: false,
        note: c.tourism ? '缺少渔业单行业有效评分' : '缺少旅游单行业有效评分',
      }
    if (!c.tourism || !c.fishing)
      return { name, ...c, included: true, note: c.tourism ? '只计入旅游一侧' : '只计入渔业一侧' }
    return { name, ...c, included: true, note: null }
  })
}

/** 原名单和模拟名单各自使用独立的样本与计数，不能复用来源视图的分母。 */
export function rosterSummary(result: Score, roster: readonly string[], memberEqual: boolean) {
  const people = participation(result, roster, memberEqual)
  const excluded = people.filter((p) => !p.included)
  return { people, excluded, count: people.length - excluded.length, issue: comparisonIssue(result) }
}

/** 四个口径维度的全部取值。顺序固定，便于在图中按同一顺序排列。 */
export const scopeDimensions = {
  weighting: ['record', 'meeting'],
  excludeHousing: [false, true],
  seafood: ['exclude', 'both'],
  memberEqual: [false, true],
} as const satisfies { [K in keyof FullScoreOptions]: readonly FullScoreOptions[K][] }

/** 列出全部口径组合；fixed 中给出的维度只取该值。 */
export function specifications(fixed: Partial<ScoreOptions> = {}): FullScoreOptions[] {
  const pick = <K extends keyof FullScoreOptions>(k: K) =>
    (fixed[k] === undefined ? scopeDimensions[k] : [fixed[k]]) as readonly FullScoreOptions[K][]
  const result: FullScoreOptions[] = []
  for (const weighting of pick('weighting'))
    for (const excludeHousing of pick('excludeHousing'))
      for (const seafood of pick('seafood'))
        for (const memberEqual of pick('memberEqual'))
          result.push({ weighting, excludeHousing, seafood, memberEqual })
  return result
}

export interface Multiverse {
  runs: { options: FullScoreOptions; score: Score }[]
  total: number
  /** 分差可比（两行业都有有效值）的组合数。 */
  comparable: number
  positive: number
  negative: number
  zero: number
  min: number | null
  max: number | null
}

/**
 * 多元宇宙检验：同一批记录在全部口径组合下各算一次分差。
 * 用来回答“这个结论在多少种口径下成立”，避免只展示对结论有利的一种算法。
 */
export function multiverse(rows: readonly Stance[], fixed: Partial<ScoreOptions> = {}): Multiverse {
  const runs = specifications(fixed).map((options) => ({ options, score: score(rows, options) }))
  const gaps = runs.map((r) => r.score.gap).filter((g): g is number => g !== null)
  const eps = 1e-9
  return {
    runs,
    total: runs.length,
    comparable: gaps.length,
    positive: gaps.filter((g) => g > eps).length,
    negative: gaps.filter((g) => g < -eps).length,
    zero: gaps.filter((g) => Math.abs(g) <= eps).length,
    min: gaps.length ? Math.min(...gaps) : null,
    max: gaps.length ? Math.max(...gaps) : null,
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

/**
 * 把 16 种口径的结果归为一个方向判断。分差为 0 单独计数，不算作任何一方较高，也不算方向改变。
 * - none：全部不可比；equal：所有可比口径下都相等
 * - tourism / fishing：所有可比口径同一方向
 * - tourism-or-equal / fishing-or-equal：只出现一个方向和相等，没有反向
 * - mixed：同时出现旅游较高和渔业较高，方向随口径改变
 */
export type Direction =
  | 'none'
  | 'equal'
  | 'tourism'
  | 'fishing'
  | 'tourism-or-equal'
  | 'fishing-or-equal'
  | 'mixed'
export function direction(m: Pick<Multiverse, 'comparable' | 'positive' | 'negative' | 'zero'>): Direction {
  if (!m.comparable) return 'none'
  if (m.positive && m.negative) return 'mixed'
  if (m.positive) return m.zero ? 'tourism-or-equal' : 'tourism'
  if (m.negative) return m.zero ? 'fishing-or-equal' : 'fishing'
  return 'equal'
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
