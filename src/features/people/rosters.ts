import { rosterSummary, simulate, type ScoreOptions } from '../../shared/analytics'
import { baseRoster, members } from '../../shared/store'
import type { Query } from '../../shared/types'
import { db } from '../../shared/data'

export const rosterId = (names: readonly string[]) => [...names].sort().join('|')
export const trialRoster = ['Seal', 'Ed Helpsford', 'Simone Kat']
const trios = members.flatMap((x, i) =>
  members.slice(i + 1).flatMap((y, j) => members.slice(i + j + 2).map((z) => [x, y, z])),
)
const chair = db.members.find((m) => m.role === 'Committee Chair')!.person_id
const fishing = [
  ...new Set(
    db.stances.filter((r) => r.in_FILAH && r.participant_type === 'member').map((r) => r.participant),
  ),
]
const eps = 1e-9
const sign = (n: number | null) => (n == null ? null : Math.abs(n) < eps ? 0 : Math.sign(n))
export function combinationsReport(q: Query, options: ScoreOptions) {
  const rosterScope = { topics: q.topics, meetings: q.meetings }
  const raw = trios.map((names) => {
    const result = simulate(names, options, rosterScope)
    const add = names.filter((n) => !baseRoster.includes(n)),
      drop = baseRoster.filter((n) => !names.includes(n))
    return {
      names,
      id: rosterId(names),
      result,
      summary: rosterSummary(result, names, !!options.memberEqual),
      add,
      drop,
    }
  })
  const origin = raw.find((r) => !r.add.length)!
  const direction = sign(origin.result.gap)
  const rosters = raw
    .map((r) => {
      const gap = r.result.gap,
        current = sign(gap)
      const flipped = direction != null && current != null && direction * current < 0
      const rank =
        gap === null ? null : 1 + raw.filter((a) => a.result.gap != null && a.result.gap < gap - eps).length
      return { ...r, gap, flipped, rank }
    })
    .sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99) || x.id.localeCompare(y.id))
  const single = rosters.filter((r) => r.drop.length === 1)
  const byId = new Map(rosters.map((r) => [r.id, r]))
  const base = byId.get(rosterId(baseRoster))!,
    other = byId.get(rosterId(fishing))!
  const distances = rosters.flatMap((x, i) =>
    rosters
      .slice(i + 1)
      .map((y) => ({
        x,
        y,
        gap: x.gap == null || y.gap == null ? null : Math.abs(x.gap - y.gap),
        common: x.names.filter((n) => y.names.includes(n)),
      })),
  )
  const distance = base.gap == null || other.gap == null ? null : Math.abs(base.gap - other.gap)
  const comparable = distances.filter((x) => x.gap != null)
  const onlyChair = comparable.filter((x) => x.common.length === 1 && x.common[0] === chair)
  const rank = (pairs: typeof distances) =>
    distance == null ? null : 1 + pairs.filter((d) => d.gap! > distance + eps).length
  const pairs = {
    total: distances.length,
    distance,
    count: comparable.length,
    rank: rank(comparable),
    chairRank: rank(onlyChair),
    chairCount: onlyChair.length,
  }
  return {
    rosters,
    byId,
    base,
    other,
    single,
    flips: single.filter((r) => r.flipped),
    comparable: single.filter((r) => r.gap !== null).length,
    pairs,
  }
}
export type RosterTrial = ReturnType<typeof combinationsReport>['rosters'][number]
