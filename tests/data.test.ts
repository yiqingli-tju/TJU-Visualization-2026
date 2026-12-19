import { describe, expect, it } from 'vitest'
import { geoArea, geoMercator } from 'd3'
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
  relatedRefs,
  inScope,
  basemap,
  placeExtent,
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

// 预期值由 Python 从 data/clean 的 CSV 独立统计。
describe('跨视图高亮的相关对象', () => {
  const ferry = db.places.find((p) => p.name === 'Haacklee Ferry Terminal')!.place_id
  const ids = (refs: ReturnType<typeof relatedRefs>, kind: string) =>
    refs.filter((r) => r.kind === kind).map((r) => r.id).sort()

  it('地点穿过到访和行程连到委员，结果随来源变化', () => {
    const all = relatedRefs({ kind: 'place', id: ferry })
    expect(ids(all, 'visit')).toHaveLength(120)
    expect(ids(all, 'trip')).toHaveLength(120)
    expect(ids(all, 'member')).toEqual(db.members.map((m) => m.person_id).sort())
    expect(all.some((r) => r.kind === 'place' && r.id === ferry)).toBe(false)
    const trout = relatedRefs({ kind: 'place', id: ferry }, 'TROUT')
    expect(ids(trout, 'visit')).toHaveLength(7)
    expect(ids(trout, 'member')).toEqual(['Carol Limpet', 'Seal', 'Simone Kat', 'Tante Titan'])
    // FILAH 没有收录这个地点，不可见的对象不展开。
    expect(relatedRefs({ kind: 'place', id: ferry }, 'FILAH')).toEqual([])
  })

  it('锁定行程和筛选条件限制展开范围，不标出范围外的记录', () => {
    const locked = getTrips(filah).map((t) => t.trip_id)
    const scope = { source: 'journalist', tripIds: locked } as const
    const refs = relatedRefs({ kind: 'place', id: ferry }, scope)
    expect(ids(refs, 'visit')).toHaveLength(81)
    expect(ids(refs, 'member')).toEqual(['Carol Limpet', 'Seal', 'Simone Kat'])
    expect(ids(refs, 'trip').every((t) => locked.includes(t))).toBe(true)
    const seal = relatedRefs({ kind: 'place', id: ferry }, { source: 'journalist', members: ['Seal'] })
    expect(ids(seal, 'member')).toEqual(['Seal'])
    // 对象本身在范围外时不展开，并由 inScope 报告。
    const outside = { source: 'journalist', members: ['Seal'] } as const
    expect(inScope({ kind: 'member', id: 'Teddy Goldstein' }, outside)).toBe(false)
    expect(relatedRefs({ kind: 'member', id: 'Teddy Goldstein' }, outside)).toEqual([])
    expect(inScope({ kind: 'trip', id: 'trip_116' }, { source: 'journalist', tripIds: locked })).toBe(false)
    const topic = relatedRefs({ kind: 'topic', id: 'affordable_housing' }, { source: 'journalist', meetings: [7] })
    expect(ids(topic, 'meeting')).toEqual(['Meeting_7'])
  })

  it('委员在单方材料中只展开该方可见的行程', () => {
    const refs = relatedRefs({ kind: 'member', id: 'Teddy Goldstein' }, 'TROUT')
    expect(ids(refs, 'trip')).toEqual(['trip_116'])
    expect(ids(refs, 'visit')).toHaveLength(6)
    expect(ids(refs, 'stance')).toHaveLength(22)
  })

  it('议题展开到讨论、计划、发言委员和组织', () => {
    const refs = relatedRefs({ kind: 'topic', id: 'affordable_housing' })
    expect(ids(refs, 'item')).toHaveLength(16)
    expect(ids(refs, 'stance')).toHaveLength(24)
    expect(ids(refs, 'member')).toEqual(['Ed Helpsford', 'Simone Kat', 'Teddy Goldstein'])
    expect(ids(refs, 'organization')).toEqual(['Builders Association', 'Industrial Shipping', 'Saltwater Serenades'])
  })

  it('行程与到访互相连通，表态连回议题和会议', () => {
    expect(ids(relatedRefs({ kind: 'trip', id: 'trip_0' }), 'place')).toHaveLength(4)
    const visit = getVisits({ ...journalist, tripIds: ['trip_0'] })[0]
    const refs = relatedRefs({ kind: 'visit', id: visit.visit_id })
    expect(ids(refs, 'trip')).toEqual(['trip_0'])
    expect(ids(refs, 'member')).toEqual([visit.person_id])
    const stance = getStances(journalist)[0]
    const s = relatedRefs({ kind: 'stance', id: stance.stance_id })
    expect(ids(s, 'meeting')).toEqual(['Meeting_' + stance.meeting_no])
    expect(ids(s, 'topic')).toEqual([stance.topic_id])
  })
})

describe('地图底图', () => {
  it('29 个要素，地点范围落在底图之内', () => {
    expect(basemap.features).toHaveLength(29)
    const kinds = basemap.features.reduce<Record<string, number>>((acc, f) => {
      acc[f.properties.kind] = (acc[f.properties.kind] ?? 0) + 1
      return acc
    }, {})
    expect(kinds).toEqual({ Island: 4, 'Fishing Ground': 3, 'Ecological Preserve': 3, city: 7, buoy: 12 })
    const cities = basemap.features.filter((f) => f.properties.kind === 'city').map((f) => f.properties.name)
    expect(cities).toContain('Haacklee')
    const [w, s, e, n] = basemap.bbox
    expect(placeExtent[0]).toBeGreaterThanOrEqual(w)
    expect(placeExtent[1]).toBeGreaterThanOrEqual(s)
    expect(placeExtent[2]).toBeLessThanOrEqual(e)
    expect(placeExtent[3]).toBeLessThanOrEqual(n)
    expect(Object.isFrozen(basemap)).toBe(true)
  })

  it('多边形按 D3 约定顺时针，直接 fitExtent 时地点不会被压成一个点', () => {
    for (const f of basemap.features.filter((x) => x.geometry.type === 'Polygon')) {
      // 方向相反时 geoArea 接近 4π（整个球面）。
      expect(geoArea(f), f.properties.name).toBeLessThan(0.01)
    }
    const projection = geoMercator().fitExtent(
      [
        [0, 0],
        [800, 500],
      ],
      basemap,
    )
    const pts = db.places.filter((p) => p.lon !== null).map((p) => projection([p.lon!, p.lat!])!)
    const spread = (k: 0 | 1) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))
    expect(spread(0)).toBeGreaterThan(200)
    expect(spread(1)).toBeGreaterThan(100)
  })
})
