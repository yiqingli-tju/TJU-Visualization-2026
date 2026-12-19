import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { createAtlas } from '../src/features/activities/atlas'
import { activity } from '../src/shared/analytics'
import { emptyFilters, useInvestigation } from '../src/shared/store'
import { getTrips, getVisits } from '../src/shared/data'
import {
  buildTravel,
  calendar,
  dialAngle,
  dialIndex,
  buildMeetings,
  dayRange,
  geography,
  compareTrips,
  coverageBands,
  featuredLinks,
  placeSymbols,
} from '../src/features/activities/model'

const reporter = { source: 'journalist' } as const
const fishing = { source: 'FILAH' } as const
const ferry = 'Haacklee Ferry Terminal'
const locked = { ...reporter, tripIds: getTrips(fishing).map((t) => t.trip_id) }

describe('B · 环形日历', () => {
  it('同一个日历日的角度能还原到同一列，首尾留白不跨年', () => {
    expect(calendar).toHaveLength(125)
    expect(calendar[0]).toBe('2040-03-31')
    expect(calendar.at(-1)).toBe('2040-08-02')
    for (let i = 0; i < calendar.length; i++) {
      for (const offset of [-0.49, 0, 0.49]) {
        const angle = dialAngle(i + offset)
        expect(dialIndex(Math.sin(angle), -Math.cos(angle))).toBe(i)
      }
    }
    expect(dialIndex(0, -1)).toBeNull()
    expect(dialIndex(0, 0)).toBeNull()
  })
})

describe('B · 对照色带与地图视线引导', () => {
  it('按各自行程时间排序，分开标注地点全缺、仅缺部分和到访齐全', () => {
    const bands = coverageBands(compareTrips(locked, 'FILAH'))
    expect(bands.map(({ name, counts }) => [name, counts])).toEqual([
      ['Carol Limpet', { none: 0, partial: 68, equal: 1 }],
      ['Seal', { none: 24, partial: 26, equal: 3 }],
      ['Simone Kat', { none: 36, partial: 24, equal: 7 }],
    ])
    const items = bands.flatMap((r) => r.items)
    expect(new Set(items.map((i) => i.id)).size).toBe(189)
    expect(items.find((i) => i.id === 'trip_0')).toMatchObject({ before: 0, after: 4, kind: 'none' })
    expect(items.reduce((total, i) => total + i.after - i.before, 0)).toBe(606)
    for (const row of bands)
      expect(row.items.every((t, i) => !i || t.start >= row.items[i - 1].start)).toBe(true)
  })
  it('地点筛选和单人样本仍按可见到访计数，空样本没有虚构条带', () => {
    const byPlace = coverageBands(compareTrips({ ...locked, places: [ferry] }, 'FILAH'))
    expect(byPlace.flatMap((b) => b.items).filter((v) => v.kind === 'none')).toHaveLength(81)
    expect(coverageBands(compareTrips({ ...locked, members: ['Simone Kat'] }, 'FILAH'))).toHaveLength(1)
    expect(coverageBands(compareTrips({ ...reporter, tripIds: [] }, 'TROUT'))).toEqual([])
  })
  it('只增强同程量最高的三组，保留并列和所有 21 对原始关联', () => {
    const geo = geography(getVisits(reporter))
    const ordered = geo.links.map((l) => l.ids.length)
    const main = featuredLinks(geo.links)
    expect(main.map((l) => l.ids.length)).toEqual([117, 82, 77])
    expect(main[0]).toMatchObject({ a: 'Haacklee', b: 'South Paackland' })
    expect(geo.links).toHaveLength(21)
    expect(geo.links.map((l) => l.ids.length)).toEqual(ordered)
    expect(featuredLinks(geo.links, 1)).toHaveLength(1)
    expect(featuredLinks(geography(getVisits({ ...reporter, tripIds: ['trip_0'] })).links, 1)).toHaveLength(3)
    expect(featuredLinks([])).toEqual([])
  })
})

describe('B · 会议参与和出行覆盖', () => {
  it('区分讨论参与、计划参与和不同计划数，会议日期不能替代场次', () => {
    const board = buildMeetings(reporter)
    expect(board.discussions).toBe(99)
    expect(board.plans).toBe(75)
    expect(board.distinctPlans).toBe(68)
    expect(board.rows).toHaveLength(6)
    const tante = board.rows.find((r) => r.name === 'Tante Titan')!
    expect(tante.cells).toHaveLength(16)
    expect(tante).toMatchObject({ stances: 54, discussions: 28, plans: 26, distinctPlans: 26 })
    expect(tante.cells[7].records).toHaveLength(15)
    expect(board.dates).toEqual({ 13: '2040-07-03', 15: '2040-07-17' })
    expect(board.rows.every((r) => !r.cells[12].records.length && !r.cells[14].records.length)).toBe(true)
    expect(buildMeetings({ ...reporter, dateRange: ['2040-07-03', '2040-07-03'] }).plans).toBe(75)
    expect(buildMeetings(fishing).dates).toEqual({})
  })
  it('矩阵分清空场、零分、未评分，保留真实记录用于回查', () => {
    const board = buildMeetings(reporter)
    const seal = board.rows.find((r) => r.name === 'Seal')!
    expect(seal.cells[0].zero).toBe(1)
    expect(seal.cells[0].unscored).toBe(0)
    expect(seal.cells[0].records[0].sentiment).toBe(0)
    expect(board.rows.flatMap((r) => r.cells).reduce((n, c) => n + c.unscored, 0)).toBe(9)
    const limited = buildMeetings({ ...reporter, members: ['Simone Kat'], meetings: [3] })
    expect(limited.rows).toHaveLength(1)
    expect(limited.rows[0].cells[2].unscored).toBe(2)
    expect(limited.rows[0].cells[0].records).toHaveLength(0)
  })
  it('按人合并区间后对照两个时间口径，识别跨日、重叠和单一时刻', () => {
    const travel = buildTravel(reporter)
    expect(travel.journeys).toHaveLength(342)
    expect(travel.visits).toHaveLength(1363)
    expect(travel.journeys.filter((j) => j.overnight)).toHaveLength(27)
    expect(travel.journeys.filter((j) => j.overlapIds.length)).toHaveLength(65)
    expect(travel.journeys.reduce((total, j) => total + j.overlapIds.length, 0)).toBe(72)
    expect(travel.journeys.filter((j) => j.groups.length === 1)).toHaveLength(59)
    expect(travel.byId.get('trip_78')!.overnight).toBe(true)
    expect(travel.byId.get('trip_78')!.overlapIds.length).toBeGreaterThan(0)
    expect(buildTravel({ ...reporter, tripIds: ['trip_78'] }).byId.get('trip_78')!.overlapIds).toEqual([])
    expect(travel.byId.get('trip_70')!.duration).toBe(1740)
    expect(travel.byId.get('trip_70')!.observed).toBe(1380)
    expect(travel.byId.get('trip_2')!.duration).toBe(0)
    expect(activity(reporter)).toMatchObject({ coveredMinutes: 143558, observedMinutes: 103210 })
    expect(activity({ ...reporter, members: ['Tante Titan'] })).toMatchObject({
      stances: 54,
      trips: 49,
      coveredMinutes: 7609,
      observedMinutes: 4014,
    })
  })
  it('按到访日绘制轨道，空行程保留在开始日，单方不泄漏记者版时间', () => {
    const travel = buildTravel(fishing)
    expect(travel.journeys).toHaveLength(189)
    expect(travel.visits).toHaveLength(165)
    expect(travel.byId.get('trip_0')!.groups).toHaveLength(0)
    expect(travel.days.reduce((n, d) => n + d.empty.length, 0)).toBe(60)
    expect(travel.days.reduce((n, d) => n + d.visits.length, 0)).toBe(165)
    expect(
      travel.journeys.every(
        (j) =>
          j.duration === null && j.observed === null && j.overnight === null && j.overlapIds.length === 0,
      ),
    ).toBe(true)
    const narrow = buildTravel({ ...reporter, places: [ferry] })
    expect(narrow.journeys.every((j) => j.duration === null && j.observed === null)).toBe(true)
    expect(narrow.visits).toHaveLength(120)
    const day = buildTravel(reporter).days.filter((d) => d.date === '2040-07-03')
    expect(day).toHaveLength(6)
    expect(day.reduce((n, d) => n + d.visits.length, 0)).toBe(35)
    expect(
      buildTravel({ ...reporter, tripIds: ['trip_70'] })
        .days.map((d) => d.date)
        .sort(),
    ).toEqual(['2040-05-13', '2040-05-14'])
  })
  it('保留同刻到访的并列结构，按筛选后的地点重建时间组', () => {
    const trip = buildTravel({ ...reporter, tripIds: ['trip_0'] }).journeys[0]
    expect(trip.groups.map((g) => g.visits.length)).toEqual([2, 1, 1])
    expect(trip.groups[0].time).toBe('2040-04-24 16:17:00')
    expect(trip.groups[0].visits.map((v) => v.place_id).sort()).toEqual(['581853838', '582184557'])
    const only = buildTravel({ ...reporter, tripIds: ['trip_0'], places: ['581853838'] })
    expect(only.visits[0].tied_time).toBe(false)
    expect(only.journeys[0].groups[0].visits).toHaveLength(1)
  })
})

describe('B · 地点与同程对照', () => {
  it('地点重叠时保留最频繁地点的锚点，展开小点，避免拖动高亮时跳位', () => {
    const coords = [
      { id: '码头', x: 88, y: 50, r: 16 },
      { id: '检查站', x: 89, y: 51, r: 3 },
      { id: '同一位置', x: 89, y: 51, r: 3 },
    ]
    const points = placeSymbols(coords, 300, 200)
    expect(points.get('码头')).toMatchObject({ x: 88, y: 50 })
    for (const p of coords)
      for (const q of coords)
        if (p.id !== q.id) {
          const a = points.get(p.id)!,
            b = points.get(q.id)!
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(p.r + q.r)
        }
    expect(placeSymbols([...coords].reverse(), 300, 200)).toEqual(points)
  })
  it('按最近城市聚合，城市连线按共享行程去重，不把同刻地点串成路径', () => {
    const geo = geography(getVisits(reporter))
    expect(geo.places).toHaveLength(159)
    expect(geo.cities).toHaveLength(7)
    expect(geo.cities.find((c) => c.id === 'Paackland')!.visits).toHaveLength(321)
    expect(geo.links.find((l) => l.a === 'Haacklee' && l.b === 'South Paackland')!.ids).toHaveLength(117)
    const single = geography(getVisits({ ...reporter, tripIds: ['trip_0'] }))
    expect(single.cities.find((c) => c.id === 'Centralia')!.visits).toHaveLength(2)
    expect(single.links).toHaveLength(3)
    expect(single.links.every((l) => l.ids.length === 1)).toBe(true)
    expect(geography([]).cities).toEqual([])
  })
  it('同样 189 个 ID 中的 606 条新增到访按区域分解，保持原有空行程', () => {
    const diff = compareTrips(locked, 'FILAH')
    expect(diff.before.journeys).toHaveLength(189)
    expect(diff.before.visits).toHaveLength(165)
    expect(diff.after.visits).toHaveLength(771)
    expect(diff.recovered).toHaveLength(60)
    expect(diff.extra).toHaveLength(606)
    expect(diff.extra.filter((v) => v.zone === 'government')).toHaveLength(542)
    expect(diff.before.byId.get('trip_0')!.visits).toHaveLength(0)
    expect(diff.after.byId.get('trip_0')!.visits).toHaveLength(4)
    expect(diff.extra.filter((v) => v.trip_id === 'trip_0')).toHaveLength(4)
    expect(compareTrips(reporter, 'FILAH').after.journeys).toHaveLength(189)
    expect(compareTrips(reporter, 'TROUT').before.journeys).toHaveLength(18)
    expect(compareTrips({ ...reporter, tripIds: [] }, 'TROUT').after.visits).toHaveLength(0)
  })
  it('锁定与筛选取交集，地点统计只引用当前可见到访', () => {
    const p = geography(getVisits(locked)).places.find((v) => v.id === ferry)!
    expect(p.visits).toHaveLength(81)
    expect([...new Set(p.visits.map((v) => v.person_id))].sort()).toEqual([
      'Carol Limpet',
      'Seal',
      'Simone Kat',
    ])
    const smaller = compareTrips({ ...locked, members: ['Carol Limpet'] }, 'FILAH')
    expect(smaller.after.visits).toHaveLength(362)
    expect(smaller.extra).toHaveLength(263)
    expect(compareTrips({ ...locked, members: ['Teddy Goldstein'] }, 'FILAH').extra).toHaveLength(0)
  })
  it('先固定行程再筛地点，原材料完全缺少码头时不得丢掉记者版的 81 条边', () => {
    const narrowed = compareTrips({ ...locked, places: [ferry] }, 'FILAH')
    expect(narrowed.before.visits).toHaveLength(0)
    expect(narrowed.after.visits).toHaveLength(81)
    expect(narrowed.extra).toHaveLength(81)
    expect(narrowed.recovered).toHaveLength(81)
    expect(narrowed.after.hasTime).toBe(false)
  })
})

describe('B · 共享联动', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.stubGlobal('localStorage', { getItem: () => null })
  })
  afterEach(() => vi.unstubAllGlobals())
  it('从全量调查到 60 次空行程再选一趟，只高亮这趟及相关地点，公共明细同步', () => {
    const scope = effectScope()
    const a = scope.run(() => createAtlas('map'))!
    a.show('compare')
    expect(a.compare?.extra).toHaveLength(606)
    a.list(
      '原先无到访的行程',
      a.compare!.recovered.map((j) => j.trip.trip_id),
      true,
    )
    expect(a.selected).toHaveLength(60)
    a.openTrip(a.travel.byId.get('trip_0')!)
    expect(a.selected).toEqual([{ kind: 'trip', id: 'trip_0' }])
    expect(a.store.selected?.id).toBe('trip_0')
    expect(a.store.visits).toHaveLength(4)
    expect(a.store.marked('member', 'Seal')).toBeNull()
    expect(a.store.marked('member', 'Simone Kat')).toBe('related')
    a.selectPlace(ferry)
    expect(a.marked('place', ferry)).toBe('direct')
    expect(a.people.filter((p) => a.marked('member', p.name))).toHaveLength(3)
    a.lock()
    expect(a.mode).toBe('map')
    expect(a.pane.kind).toBe('place')
    expect(a.people.filter((p) => a.marked('member', p.name))).toHaveLength(6)
    expect(a.travel.visits).toHaveLength(1363)
    scope.stop()
  })
  it('场次联动和历史恢复保留证据 ID，同时保持真实样本', () => {
    const scope = effectScope()
    const a = scope.run(() => createAtlas('meetings'))!
    const c = a.board.rows.find((p) => p.name === 'Tante Titan')!.cells[7]
    a.openCell(c, c.records[1].stance_id)
    expect(a.store.selected?.id).toBe(c.records[1].stance_id)
    expect(a.activeCell?.records).toHaveLength(15)
    expect(a.summary.stances).toBe(174)
    expect(a.marked('member', 'Tante Titan')).toBe('related')
    const snap = a.store.capture('Q2')
    a.store.reset()
    expect(a.mode).toBe('map')
    a.store.restore(snap)
    expect(a.mode).toBe('meetings')
    expect(a.activeCell?.no).toBe(8)
    a.closeCell()
    expect(a.focus).toBeNull()
    expect(a.selected).toHaveLength(0)
    scope.stop()
  })
  it('锁定范围为空时不能误报全量记者版，也不能把补证明细当成全部', () => {
    const scope = effectScope()
    const a = scope.run(() => createAtlas('map'))!
    a.store.applyFilters({ ...emptyFilters(), members: ['Teddy Goldstein'] })
    a.startComparison('FILAH')
    expect(a.compare).toBeNull()
    expect(a.notice).not.toBe('')
    expect(a.state.lock).toBeNull()
    a.store.reset()
    a.selectSource('FILAH')
    a.store.change('看补证', { missing: true })
    expect(a.summary.trips).toBe(153)
    expect(a.travel.visits).toHaveLength(592)
    expect(a.store.summary.trips).toBe(189)
    scope.stop()
  })
  it('拖动方向不改变日期范围，刷选含当天首尾，清除后保留地点', () => {
    const s = useInvestigation()
    expect(dayRange('2040-07-05', '2040-07-03')).toEqual(['2040-07-03 00:00:00', '2040-07-05 23:59:59'])
    s.chooseSource('FILAH')
    s.toggleLock()
    s.chooseSource('journalist')
    s.select([{ kind: 'place', id: ferry }])
    expect(s.selection.marks.get('member:Seal')).toBe('related')
    expect(s.marked('member', 'Teddy Goldstein')).toBeNull()
    s.toggleLock()
    expect(s.marked('member', 'Teddy Goldstein')).toBe('related')
    s.brushTime(dayRange('2040-07-03', '2040-07-03'))
    expect(s.selection.brushed).toBe(35)
    // 只在 7 月 3 日当天的 35 条观测上重建同程关系，不能把跨日行程的其他城市算入。
    const dayGeo = geography(getVisits(reporter).filter((v) => s.marked('visit', v.visit_id) === 'direct'))
    expect(dayGeo.links).toHaveLength(14)
    expect(dayGeo.cities.some((c) => c.id === 'Himark')).toBe(false)
    expect(s.summary.visits).toBe(1363)
    s.brushTime(null)
    expect(s.marked('place', ferry)).toBe('direct')
    expect(s.selection.brushed).toBe(0)
    s.applyFilters({ ...emptyFilters(), members: ['Seal'] })
    expect(s.marked('member', 'Carol Limpet')).toBeNull()
  })
})
