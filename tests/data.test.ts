import { describe, expect, it } from 'vitest'
import {
  db,
  diffIds,
  getEvidence,
  getNeighbors,
  getStances,
  getTrips,
  getVisits,
  itemLinkId,
  itemPlaceId,
} from '../src/shared/data'

const journalist = { source: 'journalist' } as const
const filah = { source: 'FILAH' } as const
const trout = { source: 'TROUT' } as const
const union = { source: 'union' } as const

describe('按关系查询与补回', () => {
  it('六名委员节点不代表六人都被收录表态', () => {
    expect(db.members.filter((r) => r.in_TROUT)).toHaveLength(6)
    expect(new Set(getStances(trout).map((r) => r.participant)).size).toBe(3)
    expect([trout, filah, union, journalist].map((q) => getStances(q).length)).toEqual([54, 78, 120, 174])
    const { leftOnly, common, rightOnly } = diffIds('stance', trout, filah)
    expect([leftOnly.length, common.length, rightOnly.length]).toEqual([42, 12, 66])
    const missing = diffIds('stance', union, journalist).rightOnly
    expect(missing).toHaveLength(54)
    expect(missing.every((id) => getEvidence('stance', id)?.participant === 'Tante Titan')).toBe(true)
  })

  it('会议、议题和委员按交集筛选，不会跨域改变行程', () => {
    const q = { ...journalist, meetings: [7], topics: ['affordable_housing'], members: ['Ed Helpsford'] }
    const rows = getStances(q)
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => r.sentiment === 1 && r.in_TROUT && !r.in_FILAH)).toBe(true)
    expect(getStances({ ...q, ...filah })).toEqual([])
    expect(getTrips(q)).toHaveLength(61)
    expect(getStances({ ...q, tripIds: [] })).toEqual(rows)
    expect(getStances({ ...q, meetings: [] })).toEqual([])
    expect(getStances({ ...q, topics: [] })).toEqual([])
    expect(getStances({ ...q, members: [] })).toEqual([])
  })

  it('原始表不随聚合、排序或返回行的更改而改变', () => {
    expect(Object.isFrozen(db.stances)).toBe(true)
    expect(Object.isFrozen(db.stances[0])).toBe(true)
    const rows = getVisits({ ...journalist, tripIds: ['trip_0'] })
    rows[0].seq = 100
    expect(getEvidence('visit', rows[0].visit_id)?.seq).toBe(1)
  })
})

describe('固定行程与可见到访', () => {
  it('保留无可见到访的行程，区分未收录、0 和记者版计数', () => {
    const ids = getTrips(filah).map((t) => t.trip_id)
    const left = { ...filah, tripIds: ids }
    const right = { ...journalist, tripIds: ids }
    expect(getTrips(left).filter((t) => t.visibleVisits === 0)).toHaveLength(60)
    expect(getTrips(left).find((t) => t.trip_id === 'trip_0')).toMatchObject({
      n_visits: 4,
      visibleVisits: 0,
    })
    expect(getTrips({ ...trout, tripIds: ['trip_0'] })).toEqual([])
    expect(diffIds('trip', left, right).common).toHaveLength(189)
    const { common, leftOnly, rightOnly } = diffIds('visit', left, right)
    expect([common.length, leftOnly.length, rightOnly.length]).toEqual([165, 0, 606])
    expect(rightOnly.filter((id) => getEvidence('visit', id)?.zone === 'government')).toHaveLength(542)
  })

  it('行程开始日期包含两端；空行程集合和没有可见地点的筛选不扩为全体', () => {
    const q = { ...journalist, tripIds: ['trip_70'] }
    expect(getTrips({ ...q, dateRange: ['2040-05-13', '2040-05-13'] })).toHaveLength(1)
    expect(getTrips({ ...q, dateRange: ['2040-05-14', '2040-05-14'] })).toEqual([])
    expect(getVisits({ ...q, tripIds: [] })).toEqual([])
    expect(getTrips({ ...q, members: [] })).toEqual([])
    expect(getTrips({ ...filah, places: ['582184557'] })).toEqual([])
  })

  it('从已筛选到访重算同刻组首、顺序、下一时刻间隔', () => {
    expect(getVisits(journalist)).toEqual(db.visits)
    expect(getVisits({ ...filah, tripIds: ['trip_1'] })).toMatchObject([
      { seq: 1, tied_time: false, time_group_first: true, minutes_to_next: null },
    ])
    const q = { ...journalist, tripIds: ['trip_0'], places: ['581853838', 'Haacklee Ferry Terminal'] }
    expect(getTrips(q)[0].visibleVisits).toBe(2)
    expect(getVisits(q)).toMatchObject([
      { seq: 1, tied_time: false, time_group_first: true, minutes_to_next: 283 },
      { seq: 2, tied_time: false, time_group_first: true, minutes_to_next: null },
    ])
  })
})

describe('证据索引与邻接关系', () => {
  it('两张复合键关系表可以逐行回查，其他表按原始 ID 查询', () => {
    expect(db.item_links.every((r) => getEvidence('item_link', itemLinkId(r)) === r)).toBe(true)
    expect(db.item_places.every((r) => getEvidence('item_place', itemPlaceId(r)) === r)).toBe(true)
    expect(getEvidence('meeting', 'Meeting_13')?.date).toBe('2040-07-03')
    expect(getEvidence('meeting', 'Meeting_13', 'union')).toBeUndefined()
    expect(getEvidence('item', 'missing')).toBeUndefined()
  })

  it('同一项讨论在不同材料只展示实际可见的参与边', () => {
    const id = 'affordable_housing_Meeting_7_Debate_Discussion'
    for (const q of [trout, filah, journalist]) {
      const members = getNeighbors('item', id, q.source).filter((r) => r.kind === 'member')
      const rows = getStances(q).filter((r) => r.item_id === id)
      expect(members.map((m) => m.id)).toEqual(rows.map((r) => r.participant))
      expect(members.map((m) => m.evidence.id)).toEqual(rows.map((r) => r.stance_id))
    }
    expect(getNeighbors('trip', 'trip_0', 'FILAH').map((n) => n.kind)).toEqual(['member'])
    expect(getNeighbors('trip', 'trip_0').filter((n) => n.kind === 'place')).toHaveLength(4)
    expect(getNeighbors('trip', 'trip_0', 'TROUT')).toEqual([])
  })
})
