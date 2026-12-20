import { describe, it, expect } from 'vitest'
import { alignment } from '../src/features/sources/alignment'
import { calendar, polar, strand, weekly } from '../src/features/sources/week'
const q = { source: 'journalist' } as const
describe('按周螺旋', () => {
  it('同一星期几在每一圈对齐，结束无外推，0 条不画有效角度', () => {
    expect(calendar).toHaveLength(125)
    expect(calendar[0].date).toBe('2040-03-31')
    expect(calendar.at(-1)?.date).toBe('2040-08-02')
    for (let i = 0; i < 118; i++)
      for (let j = 0; j < 2; j++) expect(polar(i, 100)[j]).toBeCloseTo(polar(i + 7, 100)[j], 8)
    expect(strand(0, 0, 0)).toBe('')
    expect(strand(15, 1, 1)).not.toContain('NaN')
  })
  it('用实际到访日期。排除改年记录后周二高峰减弱，分母随样本改变', () => {
    const r = alignment(q, 'visit').rows
    const a = weekly(r, 'all'),
      b = weekly(r, 'original'),
      c = weekly(r, 'corrected')
    expect(a.totals).toEqual([76, 165, 1363])
    expect(a.summary[2].counts).toEqual([5, 39, 552])
    expect(a.summary[2].lost).toBe(509)
    expect([b.summary[2].counts[2], c.summary[2].counts[2]]).toEqual([112, 440])
    expect([b.totals[2], c.totals[2]]).toEqual([807, 556])
    expect(a.limit).toBe(44)
    expect(b.limit).toBe(a.limit)
    expect(a.peak.date).toBe('2040-07-17')
    expect(a.peak.lost).toBe(40)
    for (let i = 0; i < a.days.length; i++)
      expect(a.days[i].hits.length).toBe(b.days[i].hits.length + c.days[i].hits.length)
  })
  it('按行程起点归日，保留空日期，会议和锁定范围互不冒用', () => {
    const a = weekly(alignment({ ...q, meetings: [13] }, 'trip').rows, 'all')
    expect(a.summary[2].counts).toEqual([1, 67, 123])
    const b = weekly(alignment({ ...q, tripIds: [] }, 'visit').rows, 'all')
    expect(b.leaders).toHaveLength(0)
    expect(b.summary[0].shares[0]).toBeNull()
  })
})
