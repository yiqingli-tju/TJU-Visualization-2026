import { describe, expect, it } from 'vitest'
import {
  activity,
  comparisonIssue,
  direction,
  multiverse,
  participation,
  reasons,
  rosterSummary,
  score,
  simulate,
  specifications,
} from '../src/shared/analytics'
import { db, getStances, getTrips } from '../src/shared/data'
import type { Source } from '../src/shared/types'

const record = { weighting: 'record', excludeHousing: false } as const
const meeting = { weighting: 'meeting', excludeHousing: false } as const
const all = { source: 'journalist' } as const
const baseline = ['Seal', 'Ed Helpsford', 'Teddy Goldstein']
const swapped = ['Seal', 'Ed Helpsford', 'Simone Kat']

describe('行业分差', () => {
  it.each<[Source, number, number, number, number]>([
    ['TROUT', 17, 25, -0.579, -0.661],
    ['FILAH', 34, 22, 0.776, 0.679],
    ['union', 47, 41, 0.17, -0.029],
    ['journalist', 64, 41, 0.142, -0.029],
  ])('%s 逐条和合并口径', (source, tourism, fishing, perEdge, perMeeting) => {
    const rows = getStances({ source })
    const result = score(rows, record)
    expect(result.tourism.count).toBe(tourism)
    expect(result.fishing.count).toBe(fishing)
    expect(result.gap).toBeCloseTo(perEdge, 3)
    const merged = score(rows, meeting)
    expect(merged.gap).toBeCloseTo(perMeeting, 3)
    expect(merged.ids).toEqual(result.ids)
  })

  it('排除组织与未知人员，保留零值，记录去重且可回查', () => {
    const result = score([...db.stances, ...db.stances], meeting)
    expect(result).toMatchObject({
      tourism: { count: 64, groups: 24 },
      fishing: { count: 41, groups: 19 },
      mixed: 13,
      unlabelled: 56,
      missingSentiment: 9,
    })
    expect(new Set(result.ids).size).toBe(105)
    expect(db.stances.some((r) => r.sentiment === 0 && result.ids.includes(r.stance_id))).toBe(true)
    expect(db.stances.some((r) => r.sentiment === null && result.ids.includes(r.stance_id))).toBe(false)
  })

  it('缺一侧则分差不可比，排除住房后保留其他口径', () => {
    expect(simulate(['Carol Limpet'], record)).toMatchObject({
      gap: null,
      tourism: { count: 11 },
      fishing: { mean: null, count: 0 },
    })
    expect(score([], meeting).gap).toBeNull()
    const noHousing = score(db.stances, { ...meeting, excludeHousing: true })
    expect(noHousing.gap).toBeCloseTo(0.067, 3)
    expect(noHousing.excludedHousing).toBe(14)
    expect(noHousing.fishing.count).toBe(27)
    expect(score(db.stances, meeting).fishing.count).toBe(41)
  })
})

describe('换人实验', () => {
  it('从记者版构造假设名单，按 ID 限制议题与会议', () => {
    expect(simulate(baseline, record).gap).toBeCloseTo(-0.579, 3)
    expect(simulate(swapped, record).gap).toBeCloseTo(0.49, 3)
    expect(simulate(swapped, meeting).gap).toBeCloseTo(0.36, 3)
    const filters = { meetings: [7], topics: ['affordable_housing'] }
    const rows = getStances({ ...all, members: swapped, ...filters })
    expect(rows.length).toBeGreaterThan(0)
    expect(simulate(swapped, record, filters)).toEqual(score(rows, record))
  })

  it('九种单人替换中，逐条计权三种翻正，合并计权仅一种', () => {
    const candidates = db.members.map((m) => m.person_id).filter((p) => !baseline.includes(p))
    const teams = baseline.flatMap((out) =>
      candidates.map((incoming) => baseline.map((p) => (p === out ? incoming : p))),
    )
    expect(teams).toHaveLength(9)
    expect(teams.filter((team) => (simulate(team, record).gap ?? 0) > 0)).toHaveLength(3)
    expect(teams.filter((team) => (simulate(team, meeting).gap ?? 0) > 0)).toEqual([swapped])
  })
})

describe('跨表活动', () => {
  it('按人合并推断区间和首末观测区间，保留参与边与不同计划的区别', () => {
    expect(activity(all)).toMatchObject({
      meetings: 13,
      discussions: 99,
      plans: 75,
      distinctPlans: 68,
      stances: 174,
      trips: 342,
      visits: 1363,
      distinctPlaces: 159,
      tripsWithVisits: 342,
      coveredMinutes: 143558,
      observedMinutes: 103210,
    })
    expect(activity({ ...all, members: ['Tante Titan'] })).toMatchObject({
      stances: 54,
      trips: 49,
      coveredMinutes: 7609,
      observedMinutes: 4014,
    })
    expect(activity({ ...all, tripIds: ['trip_70'] })).toMatchObject({
      coveredMinutes: 1740,
      observedMinutes: 1380,
    })
  })

  it('固定渔业方行程仍可切换来源，单方不取记者版推断时长', () => {
    const tripIds = getTrips({ source: 'FILAH' }).map((t) => t.trip_id)
    expect(activity({ source: 'FILAH', tripIds })).toMatchObject({
      trips: 189,
      tripsWithVisits: 129,
      visits: 165,
      coveredMinutes: null,
      observedMinutes: null,
    })
    expect(activity({ ...all, tripIds })).toMatchObject({ trips: 189, tripsWithVisits: 189, visits: 771 })
    expect(activity({ ...all, places: [] })).toMatchObject({ visits: 0, coveredMinutes: null })
  })

  it('Teddy 的表态数相同，出行证据不同', () => {
    const members = ['Teddy Goldstein']
    expect(activity({ source: 'TROUT', members })).toMatchObject({ stances: 22, trips: 1, visits: 6 })
    expect(activity({ ...all, members })).toMatchObject({ stances: 22, trips: 43, visits: 223 })
  })
})

describe('委员理由', () => {
  it('分开计算含理由的记录数、不同原文数与按词命中的记录数', () => {
    const result = reasons(db.stances)
    expect(result).toMatchObject({ count: 165, missing: 9, distinct: 32 })
    expect(result.phrases[0]).toMatchObject({ count: 34 })
    const word = result.words.find((w) => w.text === 'tourism')
    const hits = getStances(all).filter((r) => /\btourism\b/i.test(r.reason ?? ''))
    expect(word?.ids).toEqual(hits.map((r) => r.stance_id))
    expect(word?.count).toBe(hits.length)
    expect(result.words.some((w) => w.text === 'the')).toBe(false)
  })
})

// 预期值由 Python 从 data/clean/stances.csv 独立复算，不依赖本仓库的 TypeScript 实现。
describe('口径补全与多元宇宙检验', () => {
  const journalist = getStances({ source: 'journalist' })

  it('省略新维度时与原口径完全一致', () => {
    for (const source of ['TROUT', 'FILAH', 'union', 'journalist'] as const) {
      const rows = getStances({ source })
      for (const weighting of ['record', 'meeting'] as const)
        for (const excludeHousing of [false, true])
          expect(score(rows, { weighting, excludeHousing, seafood: 'exclude', memberEqual: false })).toEqual(
            score(rows, { weighting, excludeHousing }),
          )
    }
  })

  it('海鲜节两边都算：13 条同时计入旅游与渔业', () => {
    const r = score(journalist, { ...record, seafood: 'both' })
    expect(r.gap).toBeCloseTo(0.093, 3)
    expect(r.tourism.count).toBe(77)
    expect(r.fishing.count).toBe(54)
    expect(r.seafoodBoth).toBe(13)
    expect(new Set(r.ids).size).toBe(r.ids.length)
    expect(r.ids).toHaveLength(64 + 41 + 13)
  })

  it('每位委员等权：只保留两行业都有评分的委员，记者版由正转负', () => {
    const r = score(journalist, { ...record, memberEqual: true })
    expect(r.gap).toBeCloseTo(-0.157, 3)
    expect(r.comparable).toEqual(['Ed Helpsford', 'Seal', 'Simone Kat', 'Teddy Goldstein'])
    expect(r.tourism.groups).toBe(4)
    expect(r.ids.every((id) => !id.includes('Carol Limpet') && !id.includes('Tante Titan'))).toBe(true)
    const both = score(journalist, { ...record, seafood: 'both', memberEqual: true })
    expect(both.gap).toBeCloseTo(-0.191, 3)
    expect(both.comparable).toHaveLength(6)
    expect(score(journalist, { ...meeting, excludeHousing: true, memberEqual: true }).gap).toBeCloseTo(
      -0.168,
      3,
    )
  })

  it('两侧评分都存在但由不同委员提供，等权时应说明无法配对', () => {
    const rows = getStances({ ...all, members: ['Carol Limpet', 'Ed Helpsford'], meetings: [10] })
    const pooled = score(rows, record)
    expect(pooled).toMatchObject({ tourism: { count: 2 }, fishing: { count: 2 }, gap: -0.5 })
    expect(comparisonIssue(pooled)).toBeNull()
    const paired = score(rows, { ...record, memberEqual: true })
    expect(paired).toMatchObject({ comparable: [], tourism: { count: 0 }, fishing: { count: 0 }, gap: null })
    expect(comparisonIssue(paired)).toBe('unpaired')
  })

  it('区分单边缺值、双边缺值和可比的零分差', () => {
    const seafood = getStances({ ...all, topics: ['seafood_festival'] })
    const housing = getStances({ ...all, topics: ['affordable_housing'] })
    for (const memberEqual of [false, true]) {
      const options = { ...record, memberEqual }
      expect(comparisonIssue(simulate(['Carol Limpet'], options))).toBe('no-fishing')
      expect(comparisonIssue(score(housing, options))).toBe('no-tourism')
      expect(comparisonIssue(score(housing, { ...options, excludeHousing: true }))).toBe('empty')
      expect(comparisonIssue(score(seafood, options))).toBe('empty')
      expect(comparisonIssue(score(seafood, { ...options, seafood: 'both' }))).toBeNull()
    }
  })

  it('列出 16 种组合，固定维度后只展开其余维度', () => {
    expect(specifications()).toHaveLength(16)
    expect(new Set(specifications().map((o) => JSON.stringify(o))).size).toBe(16)
    expect(specifications({ weighting: 'meeting' })).toHaveLength(8)
    expect(specifications({ weighting: 'meeting' }).every((o) => o.weighting === 'meeting')).toBe(true)
  })

  it.each<[Source, number, number, number, number]>([
    ['TROUT', 0, 16, -0.661, -0.392],
    ['FILAH', 16, 0, 0.155, 0.776],
    ['union', 5, 11, -0.221, 0.181],
    ['journalist', 5, 11, -0.224, 0.153],
  ])('%s 在 16 种口径下的方向', (source, positive, negative, min, max) => {
    const m = multiverse(getStances({ source }))
    expect(m).toMatchObject({ total: 16, comparable: 16, positive, negative, zero: 0 })
    expect(m.min).toBeCloseTo(min, 3)
    expect(m.max).toBeCloseTo(max, 3)
  })

  it('方向判断把分差为零单独计数，不误判为方向改变', () => {
    // 只看海鲜节：排除海鲜节的 8 种不可比，两边都算的 8 种两行业相等。
    const seafood = multiverse(getStances({ source: 'journalist', topics: ['seafood_festival'] }))
    expect(seafood).toMatchObject({ positive: 0, negative: 0, zero: 8, comparable: 8 })
    expect(direction(seafood)).toBe('equal')
    expect(direction(multiverse(getStances({ source: 'journalist' })))).toBe('mixed')
    expect(direction(multiverse(getStances({ source: 'TROUT' })))).toBe('fishing')
    expect(direction(multiverse(getStances({ source: 'FILAH' })))).toBe('tourism')
    expect(direction({ comparable: 0, positive: 0, negative: 0, zero: 0 })).toBe('none')
    expect(direction({ comparable: 3, positive: 2, negative: 0, zero: 1 })).toBe('tourism-or-equal')
    expect(direction({ comparable: 3, positive: 0, negative: 1, zero: 2 })).toBe('fishing-or-equal')
  })

  it('每位委员等权时说明实际计入的人和被排除的原因', () => {
    const roster = ['Carol Limpet', 'Tante Titan', 'Teddy Goldstein']
    const equal = simulate(roster, { ...record, memberEqual: true })
    expect(equal.gap).toBeCloseTo(-1.35, 3)
    expect(equal.comparable).toEqual(['Teddy Goldstein'])
    expect(rosterSummary(simulate(baseline, { ...record, memberEqual: true }), baseline, true)).toMatchObject(
      {
        count: 3,
        excluded: [],
        issue: null,
      },
    )
    expect(rosterSummary(equal, roster, true)).toMatchObject({
      count: 1,
      excluded: [{ name: 'Carol Limpet' }, { name: 'Tante Titan' }],
      issue: null,
    })
    expect(participation(equal, roster, true)).toEqual([
      { name: 'Carol Limpet', tourism: 11, fishing: 0, included: false, note: '缺少渔业单行业有效评分' },
      { name: 'Tante Titan', tourism: 17, fishing: 0, included: false, note: '缺少渔业单行业有效评分' },
      { name: 'Teddy Goldstein', tourism: 6, fishing: 10, included: true, note: null },
    ])
    const pooled = simulate(roster, record)
    expect(participation(pooled, roster, false).map((p) => [p.included, p.note])).toEqual([
      [true, '只计入旅游一侧'],
      [true, '只计入旅游一侧'],
      [true, null],
    ])
    // 雕像议题没有行业标签，Seal 在这个范围内没有可计入的记录。
    const statue = simulate(['Seal'], record, { topics: ['statue_john_smoth'] })
    expect(participation(statue, ['Seal'], false)[0]).toMatchObject({
      included: false,
      note: '没有可计入的单行业有效评分',
    })
  })

  it('样本不足时计为不可比，不计入正负', () => {
    const m = multiverse(getStances({ source: 'journalist', members: ['Carol Limpet'] }))
    expect(m.total).toBe(16)
    // Carol 的渔业评分只来自海鲜节，排除海鲜节的 8 种组合不可比。
    expect(m.comparable).toBe(8)
    expect(m.runs.filter((r) => r.score.gap === null).every((r) => r.options.seafood === 'exclude')).toBe(
      true,
    )
  })
})
