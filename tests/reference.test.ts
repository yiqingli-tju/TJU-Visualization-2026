import { describe, expect, it } from 'vitest'
import { specifications } from '../src/shared/analytics'
import { coverage, restoreEvidence, specKey } from '../src/features/sources/model'
import { combinationsReport } from '../src/features/people/rosters'
import reference from './ac_reference.json'

// Python 从原图读参与边、会议边与行业标签，前端从清洗表独立计算。
// 两端按名单 ID 对齐，禁止仅比较排序后第 n 行或只挑能翻转的例子。
const ref = { source: 'journalist' } as const
const rounded = (v: number | null) => (v === null ? null : Number(v.toFixed(10)))
describe('前端和官方原始图独立复算', () => {
  for (const options of specifications()) {
    const key = specKey(options) as keyof typeof reference.specifications
    it(key + ' · 四来源、单独补回 Simone、全部二十份名单', () => {
      const expected = reference.specifications[key]
      const matrix = coverage(ref, options)
      expect(matrix.sources.map((s) => rounded(s.result.gap))).toEqual(expected.gaps)
      expect(rounded(restoreEvidence(ref, options, 'TROUT', ['Simone Kat']).steps[1].result.gap)).toBe(
        expected.simone,
      )
      const { byId } = combinationsReport(ref, options)
      expect(reference.trioOrder.map((id) => rounded(byId.get(id)!.gap))).toEqual(expected.trios)
    })
  }
})
