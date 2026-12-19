import { getEvidence, getParticipants, getStances, visible } from '../../shared/data'
import type { Query, Stance } from '../../shared/types'
export const outing = 'heritage_walking_tour_Meeting_7_Discussion'
export function actors(q: Query) {
  const ref = getStances({ ...q, source: 'journalist', missingFrom: undefined })
  const allowed = new Set(ref.map((r) => r.stance_id))
  const events = [...new Set(ref.map((r) => r.item_id))]
    .flatMap((id) => {
      const rows = getParticipants(id).filter(
        (r) => r.participant_type === 'organization' || allowed.has(r.stance_id),
      )
      const orgs = rows.filter((r) => r.participant_type === 'organization')
      if (!orgs.length) return []
      const members = rows.filter((r) => r.participant_type === 'member')
      const matches = members.flatMap((m) =>
        orgs
          .filter((o) => o.reason?.trim() && o.reason.trim() === m.reason?.trim())
          .map((o) => ({ member: m, org: o })),
      )
      return [
        {
          id,
          rows,
          orgs,
          members,
          matches,
          topic: members[0].topic_id,
          meeting: members[0].meeting_no,
          kind: members[0].item_kind,
        },
      ]
    })
    .sort((a, b) => a.meeting - b.meeting || a.topic.localeCompare(b.topic) || a.kind.localeCompare(b.kind))
  const links = events.flatMap((e) => e.rows)
  const count = (name: string) => links.filter((r) => r.participant === name).length
  function nodes(role: Stance['participant_type']) {
    return [...new Set(links.filter((r) => r.participant_type === role).map((r) => r.participant))]
      .map((name) => ({ name, count: count(name), rows: links.filter((r) => r.participant === name) }))
      .sort((a, b) => {
        const index = (name: string) => events.findIndex((e) => e.rows.some((r) => r.participant === name))
        return index(a.name) - index(b.name) || a.name.localeCompare(b.name)
      })
  }
  const available = links.filter((r) => visible(r, q.source))
  return { events, members: nodes('member'), organizations: nodes('organization'), links, available }
}
export type ItemGraph = ReturnType<typeof actors>
export function nearby(g: ItemGraph, edge?: string) {
  const id = edge ? getEvidence('stance', edge)?.item_id : undefined
  return g.events.find((e) => e.id === id) ?? g.events.find((e) => e.id === outing) ?? g.events[0]
}
