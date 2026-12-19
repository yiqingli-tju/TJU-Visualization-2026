import { describe, it, expect } from 'vitest'
import { defaultScoreOptions as options, comparisonIssue, multiverse } from '../src/shared/analytics'
import { getStances } from '../src/shared/data'
import { coverage, restoreEvidence, classify, compareClaim } from '../src/features/sources/model'
const q = { source: 'journalist' } as const

describe('A · Q1 收录与 Q3 补证', () => {
  it('按边计算六个人的覆盖，重合只能计一次', () => {
    const c = coverage(q, options)
    expect(c.people.length).toBe(6)
    expect(c.sources.map((s) => s.rows.length)).toEqual([54, 78, 120, 174])
    expect(c.sources.map((s) => s.result.gap?.toFixed(3))).toEqual(['-0.579', '0.776', '0.170', '0.142'])
    expect(c.people.find((x) => x.name === 'Tante Titan')?.cells.map((x) => x.share)).toEqual([0, 0, 0, 1])
    expect(c.people.find((x) => x.name === 'Seal')?.cells.map((x) => x.share)).toEqual([1, 1, 1, 1])
    expect(c.groups.map((g) => g.rows.length)).toEqual([42, 12, 66, 54])
    expect(new Set(c.groups.flatMap((g) => g.rows.map((x) => x.stance_id))).size).toBe(174)
    expect(c.groups[3].rows.every((r) => r.participant === 'Tante Titan')).toBe(true)
  })
  it('只补回 Simone 就可使逐条分差变号，按人场合并时未变号', () => {
    const a = restoreEvidence(q, options, 'TROUT', ['Simone Kat'])
    expect(a.steps[1].added).toHaveLength(45)
    expect(a.steps[1].result.gap).toBeCloseTo(0.138516, 5)
    expect(a.steps.at(-1)?.result.gap).toBeCloseTo(0.142, 3)
    const b = restoreEvidence(q, { ...options, weighting: 'meeting' }, 'TROUT', ['Simone Kat'])
    expect(b.steps[1].result.gap).toBeCloseTo(-0.118304, 5)
    expect(b.steps.at(-1)?.result.gap).toBeCloseTo(-0.029, 3)
  })
  it('换序只影响中间值，精确还原并集和记者版，不丢范围', () => {
    for (const source of ['TROUT', 'FILAH', 'union'] as const) {
      const a = restoreEvidence(q, options, source)
      const b = restoreEvidence(
        q,
        options,
        source,
        a.steps
          .slice(1)
          .map((s) => s.name)
          .reverse(),
      )
      expect(a.steps.at(-1)?.result.gap).toBeCloseTo(b.steps.at(-1)!.result.gap!)
      expect(a.steps.flatMap((x) => x.added)).toHaveLength(174)
      expect(a.steps.flatMap((x) => x.added.map((i) => i.stance_id)).sort()).toEqual(
        getStances(q)
          .map((i) => i.stance_id)
          .sort(),
      )
      expect(a.steps.some((s) => s.rows.length === 120)).toBe(true)
      expect(a.steps.at(-1)?.rows.length).toBe(174)
    }
    const f = restoreEvidence({ ...q, members: ['Seal'] }, options, 'TROUT')
    expect(f.steps).toHaveLength(1)
    const no = coverage({ ...q, meetings: [13] }, options)
    expect(no.people.every((r) => r.cells.every((c) => c.share === null))).toBe(true)
    expect(restoreEvidence({ ...q, meetings: [13] }, options, 'FILAH').steps[0].result.gap).toBeNull()
  })
  it('不可比、相等和变号分开，海鲜节证据回查去重', () => {
    const data = coverage({ ...q, topics: ['seafood_festival'] }, { ...options, seafood: 'both' })
    const { rows, result } = data.sources[3]
    const all = multiverse(rows)
    expect(all.zero).toBe(8)
    expect(all.comparable).toBe(8)
    expect(result.ids.length).toBe(13)
    expect(classify(null)).toBe('na')
    expect(classify(0)).toBe('tie')
    expect(compareClaim('TROUT', -0.58, 0.14)).toContain('减弱')
    expect(compareClaim('TROUT', -0.58, -0.03)).toContain('减弱')
    expect(compareClaim('FILAH', 0.7, 0.8)).toContain('增强')
    expect(compareClaim('FILAH', null, 0.7)).toContain('不可比')
    const pair = { ...q, members: ['Carol Limpet', 'Ed Helpsford'], meetings: [10] }
    expect(coverage(pair, options).sources[3].result.gap).toBeCloseTo(-0.5)
    expect(comparisonIssue(coverage(pair, { ...options, memberEqual: true }).sources[3].result)).toBe(
      'unpaired',
    )
  })
})

import { contrastPairs } from '../src/features/sources/model'
import { createPinia, setActivePinia } from 'pinia'
import { useInvestigation } from '../src/shared/store'

describe('A · 成对比较与复现', () => {
  it('每次只变一条规则，8 对统计单独计数', () => {
    const result = contrastPairs(multiverse(getStances(q)))
    expect(result.map((d) => d.flips.length)).toEqual([3, 1, 1, 5])
    for (const group of result) {
      expect(group.pairs).toHaveLength(8)
      expect(group.comparable).toBe(8)
      for (const { before, after } of group.pairs)
        expect(
          Object.keys(before.options).filter(
            (k) => before.options[k as keyof typeof options] !== after.options[k as keyof typeof options],
          ),
        ).toEqual([group.key])
    }
    const festival = contrastPairs(multiverse(getStances({ ...q, topics: ['seafood_festival'] })))
    expect(festival.map((r) => r.flips.length)).toEqual([0, 0, 0, 0])
    expect(festival[2].comparable).toBe(0)
  })
  it('补证次序独立保存，旧快照仍可导入，重复人名被拒绝', () => {
    setActivePinia(createPinia())
    const s = useInvestigation()
    const old = s.capture('原始')
    const restoration = { source: 'TROUT' as const, order: ['Carol Limpet', 'Simone Kat'] }
    s.change('更改补回顺序', { restoration, profileBase: 'FILAH' })
    const next = s.capture('换序')
    s.restore(old)
    expect(s.state.restoration).toBeUndefined()
    s.restore(next)
    expect(s.state.restoration).toEqual(restoration)
    expect(s.state.profileBase).toBe('FILAH')
    s.reset()
    expect(s.state.restoration).toBeUndefined()
    expect(s.state.profileBase).toBeUndefined()
    expect(() =>
      s.change('损坏的次序', { restoration: { ...restoration, order: ['Seal', 'Seal'] } }),
    ).toThrow()
  })
})
