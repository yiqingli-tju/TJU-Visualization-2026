import { describe, it, expect } from 'vitest'
import { defaultScoreOptions as options } from '../src/shared/analytics'
import { getStances, getTrips } from '../src/shared/data'
import { portrait, omissions, reasonIndex, neighborhood, debateId } from '../src/features/people/model'
import { combinationsReport, rosterId, trialRoster } from '../src/features/people/rosters'
const q = { source: 'journalist' } as const
const teddy = 'Teddy Goldstein'

describe('C · Q4 人物、抽样与原文', () => {
  it('Teddy 的参与边没变，补回 217 条到访，分开行程和到访差集', () => {
    const x = portrait(q, teddy, options, 'TROUT')
    expect(x.sources.map((r) => [r.stances, r.trips, r.visits])).toEqual([
      [22, 1, 6],
      [0, 0, 0],
      [22, 43, 223],
    ])
    expect(x.additions.visits.length).toBe(217)
    expect(x.additions.trips.length).toBe(42)
    expect(x.additions.stances.length).toBe(0)
    expect(x.additions.visits.filter((v) => v.zone === 'tourism')).toHaveLength(21)
    expect(x.sources[0].score.gap).toBeCloseTo(-1.35)
    expect(
      portrait({ ...q, members: ['Seal'] }, teddy, options, 'FILAH').sources.every((s) => !s.visits),
    ).toBe(true)
  })
  it('按 FILAH 的同批行程，区分遗漏总量和个人遗漏率', () => {
    const result = omissions(q)
    expect([result.trips, result.before, result.after, result.lost]).toEqual([189, 165, 771, 606])
    expect(result.byCount.map((r) => [r.name, r.lost, r.after])).toEqual([
      ['Carol Limpet', 263, 362],
      ['Simone Kat', 204, 238],
      ['Seal', 139, 171],
    ])
    expect(result.byRate.map((r) => r.name)).toEqual(['Simone Kat', 'Seal', 'Carol Limpet'])
    expect(result.byRate[0].rate).toBeCloseTo(204 / 238)
    const none = omissions({ ...q, members: [teddy] })
    expect(none.trips).toBe(0)
    expect(none.byRate).toHaveLength(0)
    const ferry = omissions({ ...q, places: ['Haacklee Ferry Terminal'] })
    expect(ferry.before).toBe(0)
    expect(ferry.after).toBe(81)
    expect(omissions({ ...q, tripIds: ['trip_0'] }).after).toBe(4)
    expect(
      omissions({ ...q, tripIds: getTrips({ source: 'TROUT' }).map((t) => t.trip_id) }).trips,
    ).toBeLessThan(189)
  })
  it('按原文和词分组，第7场辩论追到相反参与边，关系不越过范围', () => {
    const r = reasonIndex(q)
    expect([r.count, r.distinct, r.missing]).toEqual([165, 32, 9])
    expect(r.phrases[0].ids).toHaveLength(34)
    const n = neighborhood(q, debateId)
    expect(n.people.map((x) => x.sentiment).sort()).toEqual([-1, 1])
    expect(n.topic?.id).toBe('affordable_housing')
    expect(n.meeting?.id).toBe('Meeting_7')
    expect(neighborhood({ source: 'TROUT' }, debateId).people.map((x) => x.participant)).toEqual([
      'Ed Helpsford',
    ])
    expect(neighborhood({ ...q, missingFrom: 'TROUT' }, debateId).people.map((x) => x.participant)).toEqual([
      'Simone Kat',
    ])
    expect(neighborhood({ ...q, meetings: [8] }, debateId).people).toHaveLength(0)
    expect(neighborhood({ ...q, members: ['Seal'] }, debateId).people).toHaveLength(0)
    expect(reasonIndex({ ...q, meetings: [13] }).phrases).toEqual([])
  })
})
describe('C · Q5 反事实名单', () => {
  it.each([
    ['record', false, -0.579, 0.49, 3, 4],
    ['meeting', false, -0.661, 0.36, 1, 7],
    ['record', true, -0.392, 0.495, 5, null],
    ['meeting', true, -0.478, 0.454, 3, null],
  ] as const)('按 %s 排除住房 %s', (weighting, excludeHousing, base, after, count, rank) => {
    const x = combinationsReport(q, { ...options, weighting, excludeHousing })
    expect(new Set(x.rosters.map((r) => r.id)).size).toBe(20)
    expect(x.single).toHaveLength(9)
    expect(x.base.result.gap).toBeCloseTo(base, 3)
    expect(x.byId.get(rosterId(trialRoster))!.result.gap).toBeCloseTo(after, 3)
    expect(x.flips).toHaveLength(count)
    expect(x.pairs.total).toBe(190)
    if (rank !== null) {
      expect(x.pairs.rank).toBe(rank)
      expect(x.pairs.chairRank).toBe(1)
    }
    expect(x.base.result.ids.sort()).toEqual(
      getStances({ source: 'TROUT' })
        .filter(
          (r) =>
            r.sentiment !== null &&
            ['fishing', 'tourism'].includes(r.sector) &&
            (!excludeHousing || !r.topic_affordable_housing),
        )
        .map((r) => r.stance_id)
        .sort(),
    )
  })
  it('按委员等权逐份说明哪些人计入，保留名单的稳定 ID，不带入真实来源及人物筛选', () => {
    const x = combinationsReport(
      { ...q, members: ['Seal'], source: 'FILAH' },
      { ...options, memberEqual: true },
    )
    const r = x.byId.get(rosterId([teddy, 'Tante Titan', 'Carol Limpet']))!
    expect(r.summary.count).toBe(1)
    expect(r.result.gap).toBeCloseTo(-1.35)
    expect(r.summary.excluded.map((x) => x.name)).toEqual(['Carol Limpet', 'Tante Titan'])
    const empty = combinationsReport({ ...q, meetings: [13] }, options)
    expect(empty.rosters.every((r) => r.result.gap === null)).toBe(true)
    expect(empty.pairs.rank).toBeNull()
    expect(empty.flips).toHaveLength(0)
  })
})
