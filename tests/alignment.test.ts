import { describe, it, expect } from 'vitest'
import { alignment, includesSource, type Unit } from '../src/features/sources/alignment'
import { getTrips } from '../src/shared/data'
const q = { source: 'journalist' } as const
describe('跨来源事件对齐', () => {
  it.each([
    ['stance', [12, 42, 66, 54], 174],
    ['trip', [13, 5, 176, 148], 342],
    ['visit', [7, 69, 158, 1129], 1363],
  ] as [Unit, number[], number][])('逐条覆盖且不重数 %s', (kind, sizes, n) => {
    const m = alignment(q, kind)
    expect(m.groups.map((g) => g.rows.length)).toEqual(sizes)
    const ids = m.groups.flatMap((g) => g.bins.flatMap((b) => b.rows.map((r) => r.id)))
    expect(new Set(ids).size).toEqual(n)
    expect(ids.length).toBe(n)
    for (const g of m.groups) expect(g.bands.reduce((n, x) => n + x.count, 0)).toBe(g.rows.length)
    for (let i = 0; i < 3; i++)
      expect(m.rows.filter((x) => includesSource(x.group)[i]).length).toBe(m.totals[i])
  })
  it('同一事项两条相反意见保留两列。不推断无参与的会议日期', () => {
    const m = alignment(q, 'stance')
    const d = m.periods[6].rows.filter((r) =>
      r.record.startsWith('affordable_housing_Meeting_7_Debate_Discussion|'),
    )
    expect(d.map((x) => x.group).sort()).toEqual(['01', '10'])
    expect(m.periods[7].rows.length).toBe(37)
    expect(m.groups[3].bins[7].rows).toHaveLength(15)
    expect(m.periods[12].rows).toHaveLength(0)
    expect(m.periods[14].rows).toHaveLength(0)
  })
  it('地点和行程范围只用于出行，议题和场次只用于委员参与', () => {
    const m = alignment(
      { ...q, meetings: [13], tripIds: getTrips({ source: 'FILAH' }).map((t) => t.trip_id) },
      'visit',
    )
    expect(m.totals.slice(1)).toEqual([165, 771])
    expect(m.rows[0].stamp.length).toBeGreaterThan(5)
    expect(alignment({ ...q, places: ['Haacklee Ferry Terminal'] }, 'stance').rows.length).toBe(174)
    expect(alignment({ ...q, meetings: [13] }, 'stance').rows.length).toBe(0)
  })
})
