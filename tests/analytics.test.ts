import { describe, expect, it } from 'vitest'
import { activity, reasons, score, simulate } from '../src/shared/analytics'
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
