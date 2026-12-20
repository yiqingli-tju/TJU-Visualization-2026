import { getStances, diffIds, db } from '../../shared/data'
import { sources } from '../../shared/labels'
import { score, type ScoreOptions, type FullScoreOptions } from '../../shared/analytics'
import type { Query, Source, Stance } from '../../shared/types'
export type BaseSource = Exclude<Source, 'journalist'>
export type Party = 'FILAH' | 'TROUT'
const eps = 1e-9
export function classify(gap: number | null) {
  return gap === null ? 'na' : Math.abs(gap) < eps ? 'tie' : gap > 0 ? 'tourism' : 'fishing'
}
export const specKey = (o: FullScoreOptions) =>
  [o.weighting === 'meeting', o.excludeHousing, o.seafood === 'both', o.memberEqual].map(Number).join('')
export const specLabel = (o: FullScoreOptions) =>
  [
    o.weighting === 'meeting' ? '按人场合并' : '逐条等权',
    o.excludeHousing ? '排除住房' : '保留住房',
    o.seafood === 'both' ? '海鲜节计两边' : '海鲜节单列',
    o.memberEqual ? '委员等权' : '按记录组计权',
  ].join(' · ')
export function compareClaim(party: Party, current: number | null, full: number | null) {
  if (current === null || full === null) return '有效评分不足，前后不可比'
  const sign = party === 'TROUT' ? -1 : 1
  const before = sign * current,
    after = sign * full
  if (Math.abs(after - before) < eps) return '支持程度不变'
  if (before <= eps && after <= eps) return '两份材料均未支持该方向'
  if (before < after) return before <= eps ? '支持增强，补回后才与指控同向' : '支持增强'
  return after < -eps
    ? '支持减弱，评分方向反转'
    : Math.abs(after) < eps
      ? '支持减弱，分差归零'
      : '支持减弱，仍与指控同向'
}
function reference(q: Query): Query {
  // 补证状态只影响证据栏。这里始终对照同一组显式筛选下的真实来源。
  return { members: q.members, meetings: q.meetings, topics: q.topics, source: 'journalist' }
}
export function coverage(q: Query, options: ScoreOptions) {
  const domain = reference(q)
  const data = sources.map((source) => {
    const rows = getStances({ ...domain, source })
    return { source, rows, result: score(rows, options) }
  })
  const byName = db.members.map((m) => m.person_id).filter((n) => !q.members || q.members.includes(n))
  const people = byName.map((name) => {
    const total = data[3].rows.filter((r) => r.participant === name).length
    const cells = data.map(({ source, rows: all }) => {
      const rows = all.filter((r) => r.participant === name)
      return { source, rows, share: total ? rows.length / total : null, result: score(rows, options) }
    })
    return { name, total, cells }
  })
  const tf = diffIds('stance', { ...domain, source: 'TROUT' }, { ...domain, source: 'FILAH' })
  const left = diffIds('stance', { ...domain, source: 'union' }, domain)
  const groups = [tf.leftOnly, tf.common, tf.rightOnly, left.rightOnly].map((ids, i) => {
    const selected = new Set(ids)
    return {
      label: ['仅旅游方', '双方共有', '仅渔业方', '两方均缺'][i],
      rows: data[3].rows.filter((r) => selected.has(r.stance_id)),
    }
  })
  return { people, sources: data, groups }
}

export function restoreEvidence(
  q: Query,
  options: ScoreOptions,
  source: BaseSource,
  preferred: string[] = [],
) {
  const ref = reference(q),
    base = { ...ref, source }
  const original = getStances(base),
    all = getStances(ref)
  const absent = new Set(diffIds('stance', base, ref).rightOnly)
  const missing = all.filter((r) => absent.has(r.stance_id))
  const packets = Array.from(new Set(missing.map((r) => r.participant)))
    .map((name) => {
      const rows = missing.filter((r) => r.participant === name)
      return {
        name,
        rows,
        bothMissing: rows.every((r) => !r.in_TROUT && !r.in_FILAH),
        alone: score([...original, ...rows], options),
        without: score(
          all.filter((r) => r.participant !== name),
          options,
        ),
      }
    })
    .sort(
      (a, b) =>
        Number(a.bothMissing) - Number(b.bothMissing) ||
        b.rows.length - a.rows.length ||
        a.name.localeCompare(b.name),
    )
  const order = [...new Set([...preferred, ...packets.map((g) => g.name)])].flatMap((name) =>
    packets.filter((g) => g.name === name),
  )
  const union = new Set(all.filter((r) => r.in_TROUT || r.in_FILAH).map((r) => r.stance_id))
  const stage = (name: string, added: Stance[], rows: Stance[]) => ({
    name,
    added,
    rows,
    result: score(rows, options),
    isUnion: rows.length === union.size && rows.every((r) => union.has(r.stance_id)),
  })
  const steps = [stage(source, original, original)]
  for (const p of order) steps.push(stage(p.name, p.rows, [...steps.at(-1)!.rows, ...p.rows]))
  return { source, steps, order, missing, all, original, full: score(all, options) }
}

// 将另外三项相同的口径配对。零值与不可比不计入反向次数。
export const toggles = [
  { key: 'weighting', name: '合并人场', off: '逐条等权', on: '按人场合并' },
  { key: 'excludeHousing', name: '排除住房', off: '保留住房', on: '排除住房' },
  { key: 'seafood', name: '海鲜节跨业', off: '海鲜节单列', on: '海鲜节计入两边' },
  { key: 'memberEqual', name: '委员等权', off: '不按人等权', on: '委员等权' },
] as const
export function contrastPairs(m: import('../../shared/analytics').Multiverse) {
  const runs = new Map(m.runs.map((r) => [specKey(r.options), r]))
  return toggles.map((t, i) => {
    const pairs = m.runs.flatMap((before) => {
      const key = specKey(before.options)
      if (key[i] !== '0') return []
      const after = runs.get(key.slice(0, i) + '1' + key.slice(i + 1))
      if (!after) return []
      const a = before.score.gap,
        b = after.score.gap
      const comparable = a !== null && b !== null
      const flipped = comparable && Math.abs(a) > eps && Math.abs(b) > eps && a * b < 0
      return [{ before, after, comparable, flipped }]
    })
    return {
      ...t,
      pairs,
      comparable: pairs.filter((r) => r.comparable).length,
      flips: pairs.filter((r) => r.flipped),
    }
  })
}
