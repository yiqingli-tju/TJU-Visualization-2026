import { score, type Score, type ScoreOptions } from '../../shared/analytics'
import type { restoreEvidence } from './model'

export type Series = ReturnType<typeof restoreEvidence>
export type Step = Series['steps'][number]
const clean = (n: number) => (Math.abs(n) < 1e-9 ? 0 : n)
const difference = (a: number | null, b: number | null) => (a === null || b === null ? null : clean(b - a))
export function moved(before: Score, after: Score) {
  const a = before.gap,
    b = after.gap
  return {
    before: a,
    after: b,
    shift: difference(a, b),
    tourism: difference(before.tourism.mean, after.tourism.mean),
    fishing: difference(before.fishing.mean, after.fishing.mean),
    comparable: a !== null && b !== null,
    flipped: a !== null && b !== null && clean(a) * clean(b) < 0,
  }
}

function permutations(xs: string[]): string[][] {
  if (xs.length < 2) return [xs]
  return xs.flatMap((x) => permutations(xs.filter((y) => x !== y)).map((tail) => [x, ...tail]))
}

// 按整组恢复缺失关系。给定来源在原图中最多缺 3 人，只有 2^3 个不同样本。
// 固定委员全集的次序用于枚举和缓存，移动图上一步不重排下面六行的身份。
export function checkOrders(series: Series, options: ScoreOptions) {
  const packets = [...series.order].sort((a, b) => a.name.localeCompare(b.name))
  const cache = new Map<string, Score>()
  const original = series.steps[0].result
  const paths = (packets.length ? permutations(packets.map((g) => g.name)) : []).map((names) => {
    let last = original
    const additions = names.map((name, i) => {
      const seen = names.slice(0, i + 1)
      const extras = packets.filter((g) => seen.includes(g.name))
      const id = extras.map((g) => g.name).join('|')
      const result = cache.get(id) ?? score([...series.original, ...extras.flatMap((g) => g.rows)], options)
      cache.set(id, result)
      const delta = moved(last, result)
      last = result
      return { name, ...delta }
    })
    return { names, additions, key: names.join('|') }
  })
  const people = packets.map((g) => {
    const steps = paths.map((p) => p.additions.find((d) => d.name === g.name)!)
    const values = steps.flatMap((s) => (s.shift === null ? [] : [s.shift]))
    const count = values.length
    return {
      name: g.name,
      steps,
      count,
      crossings: steps.filter((d) => d.flipped).length,
      min: count ? Math.min(...values) : null,
      max: count ? Math.max(...values) : null,
      average: count && count === paths.length ? clean(values.reduce((a, b) => a + b, 0) / count) : null,
    }
  })
  return { paths, people, net: moved(original, series.full) }
}

export type OrderAudit = ReturnType<typeof checkOrders>
export function currentStep(series: Series, name?: string) {
  const i = series.steps.findIndex((step) => step.name === name)
  if (i <= 0) return
  const step = series.steps[i],
    prior = series.steps[i - 1]
  const taken = new Set(step.result.ids)
  const rows = step.added.filter((x) => taken.has(x.stance_id))
  return { step, prior, number: i, rows, delta: moved(prior.result, step.result) }
}
