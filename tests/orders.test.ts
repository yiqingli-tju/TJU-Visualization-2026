import { it, describe, expect } from 'vitest'
import { score, defaultScoreOptions as opts, specifications } from '../src/shared/analytics'
import { restoreEvidence } from '../src/features/sources/model'
import { checkOrders, currentStep, moved } from '../src/features/sources/orders'
const q = { source: 'journalist' } as const
describe('证据瀑布与顺序', () => {
  it('按每一步的实际分母重算，增量相加还原总变化', () => {
    const v = restoreEvidence(q, opts, 'TROUT')
    const first = currentStep(v, 'Simone Kat')!
    expect(first.rows).toHaveLength(35)
    expect(first.step.added).toHaveLength(45)
    expect(first.delta.shift).toBeCloseTo(0.71733979, 7)
    expect(first.delta.flipped).toBe(true)
    expect(first.delta.tourism! - first.delta.fishing!).toBeCloseTo(first.delta.shift!, 12)
    const study = checkOrders(v, opts)
    expect(study.paths).toHaveLength(6)
    const simone = study.people.find((x) => x.name === 'Simone Kat')!
    expect(simone.crossings).toBe(6)
    expect(simone.min).toBeCloseTo(0.464, 3)
    expect(simone.max).toBeCloseTo(0.717, 3)
    const tante = study.people.find((x) => x.name === 'Tante Titan')!
    expect(tante.min).toBeLessThan(0)
    expect(tante.max).toBeGreaterThan(0)
    expect(study.people.reduce((a, b) => a + b.average!, 0)).toBeCloseTo(study.net.shift!, 12)
  })
  it('所有来源、16 种规则和每种顺序，对照逐步独立计分', () => {
    for (const source of ['TROUT', 'FILAH', 'union'] as const)
      for (const options of specifications()) {
        const v = restoreEvidence(q, options, source)
        const data = checkOrders(v, options)
        expect(data.paths.length).toBe(source === 'union' ? 1 : 6)
        for (const path of data.paths) {
          const r = restoreEvidence(q, options, source, path.names)
          for (const [i, step] of path.additions.entries()) {
            const before = score(r.steps[i].rows, options),
              after = score(r.steps[i + 1].rows, options)
            expect(step.shift).toBeCloseTo(after.gap! - before.gap!, 11)
            expect(step.after).toBeCloseTo(after.gap!, 11)
          }
          expect(path.additions.reduce((n, x) => n + x.shift!, 0)).toBeCloseTo(data.net.shift!, 11)
        }
      }
  })
  it('缺分的过渡不连线、不算翻转或零贡献', () => {
    const empty = restoreEvidence({ ...q, meetings: [13] }, opts, 'TROUT')
    expect(checkOrders(empty, opts).paths).toHaveLength(0)
    const seafood = restoreEvidence({ ...q, topics: ['seafood_festival'] }, opts, 'TROUT')
    const a = checkOrders(seafood, opts)
    expect(a.people.length).toBeGreaterThan(1)
    expect(a.people.every((p) => p.count === 0 && p.average === null && p.crossings === 0)).toBe(true)
    expect(moved({ ...empty.full, gap: 1e-16 }, { ...empty.full, gap: -1 }).flipped).toBe(false)
  })
})
