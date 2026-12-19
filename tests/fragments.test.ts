import { it, expect, describe } from 'vitest'
import { defaultScoreOptions as opts, score, specifications } from '../src/shared/analytics'
import { restoreEvidence } from '../src/features/sources/model'
import { fragmentStudy, sortedFragments } from '../src/features/sources/fragments'
const q = { source: 'journalist' } as const
const v = restoreEvidence(q, opts, 'TROUT')
describe('同一步的证据拆分', () => {
  it('只补任一议题都不足以过零。暂不补徒步游或住房，会使该步过零消失', () => {
    const d = fragmentStudy(v, opts, 'Simone Kat', 'topic')!
    expect(d.entries.length).toBe(11)
    expect(d.entries.filter((r) => r.only.flipped)).toHaveLength(0)
    const removed = sortedFragments(d, 'omit').filter((r) => r.omit.flipped)
    expect(removed.map((x) => x.key)).toEqual(['heritage_walking_tour', 'affordable_housing'])
    expect(removed[0].records.length).toBe(11)
    expect(removed[0].minus.gap).toBeCloseTo(-0.061, 3)
    expect(removed[1].minus.gap).toBeCloseTo(-0.014, 3)
    const ms = fragmentStudy(v, opts, 'Simone Kat', 'meeting')!
    expect(ms.entries.filter((r) => r.omit.flipped).map((x) => x.key)).toEqual(['7'])
    const singles = fragmentStudy(v, opts, 'Simone Kat', 'record')!
    expect(singles.entries.length).toBe(45)
    expect(singles.entries.filter((r) => r.omit.flipped)).toHaveLength(0)
  })
  it('换序和计权后只改变当步的记录，从不删除上一步同议题的参与', () => {
    for (const o of specifications()) {
      const alt = restoreEvidence(q, o, 'TROUT', ['Tante Titan', 'Simone Kat'])
      const d = fragmentStudy(alt, o, 'Simone Kat', 'topic')!
      expect(d.prior.rows).toHaveLength(108)
      expect(d.step.rows).toHaveLength(153)
      expect(d.entries.flatMap((x) => x.records)).toHaveLength(45)
      const h = d.entries.find((x) => x.key === 'heritage_walking_tour')!
      expect(h.minus.gap).toBeCloseTo(
        score([...d.prior.rows, ...d.step.added.filter((r) => r.topic_id !== h.key)], o).gap!,
        10,
      )
      expect(h.plus.gap).toBeCloseTo(score([...d.prior.rows, ...h.records], o).gap!, 10)
      if (o.excludeHousing) expect(d.entries.find((x) => x.key === 'affordable_housing')!.omit.shift).toBe(0)
    }
  })
  it('缺失前后分数保留不可比，空调查没有步骤', () => {
    const f = restoreEvidence({ ...q, topics: ['seafood_festival'] }, opts, 'TROUT')
    const d = fragmentStudy(f, opts, 'Simone Kat', 'topic')!
    expect(d.entries.every((x) => x.omit.shift === null && !x.only.flipped)).toBe(true)
    expect(fragmentStudy(f, opts, 'Seal', 'topic')).toBeUndefined()
  })
})
