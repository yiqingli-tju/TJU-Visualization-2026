import { describe, it, expect } from 'vitest'
import { actors, outing, nearby } from '../src/features/people/actors'
import { getParticipants, getStances, hasOrganization } from '../src/shared/data'
describe('仅把同一事项下的组织参与用于核对', () => {
  it('分开计算同项出现、相同原话及相同分数', () => {
    const g = actors({ source: 'journalist' })
    expect([g.events.length, g.members.length, g.organizations.length]).toEqual([16, 5, 7])
    expect(g.links.filter((r) => r.participant_type === 'organization')).toHaveLength(20)
    expect(g.events.flatMap((e) => e.matches)).toHaveLength(2)
    const e = nearby(g)
    expect(e.id).toEqual(outing)
    expect(e.members.map((m) => m.participant)).toEqual(['Simone Kat', 'Tante Titan'])
    expect(e.orgs[0].participant).toBe('Daughters of Port Grove')
    expect(e.matches[0].member.sentiment).toEqual(1)
    expect(e.matches[0].org.sentiment).toEqual(0.5)
    expect(getParticipants(outing, 'TROUT').map((r) => r.participant)).toEqual(['Daughters of Port Grove'])
    expect(getParticipants(outing, 'FILAH')).toHaveLength(2)
    expect(getStances({ source: 'journalist' }).some((r) => r.participant_type !== 'member')).toBe(false)
  })
  it('按委员、场次、议题限制网络；没有参与边不补人', () => {
    const g = actors({ source: 'FILAH', members: ['Simone Kat'] })
    expect(g.events).toHaveLength(2)
    expect(g.members.map((m) => m.name)).toEqual(['Simone Kat'])
    expect(actors({ source: 'TROUT', meetings: [13] }).links).toHaveLength(0)
    expect(hasOrganization(outing + '|Simone Kat|0')).toBe(true)
    expect(hasOrganization('affordable_housing_Meeting_7_Debate_Discussion|Simone Kat|0')).toBe(false)
  })
})
