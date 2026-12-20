import { describe, expect, it, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { db, getEvidence, getVisits, visible } from '../src/shared/data'
import { defaultScoreOptions } from '../src/shared/analytics'
import { emptyFilters, initialView, useInvestigation } from '../src/shared/store'
import {
  dayTrip,
  materialGaps,
  restorationPath,
  register,
  resolvePassage,
  materials,
  speakerRows,
  visitPatch,
  statementPatch,
} from '../src/features/soundings/model'
import {
  chartCameras,
  chartPositions,
  mapScene,
  timeGeometry,
  margin,
  clamp,
} from '../src/features/soundings/geometry'
import { useDesk } from '../src/features/soundings/useDesk'
import { calendar } from '../src/features/activities/model'

const all = register({ source: 'journalist' })
const trips = [...all.values()].flatMap((m) => m.trips)
const teddy = all.get('Teddy Goldstein')!
const example = teddy.trips.find((t) => t.id === 'trip_116')!
const simone = 'Simone Kat'

describe('行程工作台 · 真实记录', () => {
  it('六位委员，所有到访边都在一趟行程和一个真实日期中，各出现一次', () => {
    expect(all.size).toBe(6)
    expect(trips.length).toBe(342)
    expect(calendar.length).toBe(125)
    const expected = db.visits.map((v) => v.visit_id).sort()
    expect(trips.flatMap((t) => t.moments.flatMap((m) => m.points.map((v) => v.visit_id))).sort()).toEqual(
      expected,
    )
    expect(
      [...all.values()].flatMap((m) => m.days.flatMap((day) => day.visits.map((v) => v.visit_id))).sort(),
    ).toEqual(expected)
    for (const p of trips.flatMap((t) => t.points)) {
      const place = getEvidence('place', p.place_id)!
      expect([p.lon, p.lat]).toEqual([place.lon, place.lat])
      for (const s of materials) {
        const edge = getEvidence('visit', p.visit_id, s)
        const node = getEvidence('place', p.place_id, s)
        expect(p.presence[s]).toBe(edge ? 'edge' : node ? 'node' : 'absent')
      }
    }
  })
  it('按人和来源复算全期及本趟，地点节点不等同于到访', () => {
    const total = (rows: typeof teddy.points) =>
      materials.map((s) => rows.filter((v) => visible(v, s)).length)
    expect(total(teddy.points)).toEqual([6, 0, 223])
    expect(total(example.points)).toEqual([6, 0, 6])
    expect(example.moments.map((m) => m.points.length)).toEqual([1, 1, 1, 3])
    expect(example.points.filter((p) => p.presence.FILAH === 'node').map((p) => p.site)).toEqual([
      'Anchor Way Grill',
    ])
    expect(
      getVisits({ source: 'FILAH', places: ['30188848'] })
        .map((v) => v.person_id)
        .sort(),
    ).toEqual(['Seal', simone, simone])
    expect(example.moments[3].points.reduce((n, v) => n + teddy.sites.get(v.place_id)!.length, 0)).toBe(39)
  })
  it('有行程没到访、补证模式、日期限制与地点限制不能改变比对口径', () => {
    const visit = register({ source: 'FILAH', tripIds: ['trip_0'] }).get(simone)!
    expect(visit.points.length).toBe(4)
    expect(visit.points.filter((p) => p.presence.FILAH === 'edge')).toHaveLength(0)
    expect(register({ source: 'journalist', missingFrom: 'FILAH', tripIds: ['trip_0'] }).size).toBe(0)
    expect(
      register({
        source: 'journalist',
        members: [simone],
        places: ['30188848'],
        dateRange: ['2040-06-01', '2040-06-01'],
      }).size,
    ).toBe(0)
    expect(register({ source: 'journalist', tripIds: [] }).size).toBe(0)
    const locked = db.trips.filter((t) => t.in_FILAH).map((t) => t.trip_id)
    const scope = register({ source: 'FILAH', tripIds: locked })
    const entries = [...scope.values()].flatMap((log) => log.points)
    expect(entries).toHaveLength(771)
    expect(entries.filter((v) => v.in_FILAH)).toHaveLength(165)
  })
  it('跨夜时用完整日期排序。日历跳到次日的观测时刻，不跳回起点', () => {
    const t = teddy.trips.find((t) => t.id === 'trip_7')!
    expect(t.points).toHaveLength(12)
    expect(t.moments).toHaveLength(8)
    const found = dayTrip(teddy, calendar.indexOf('2040-07-18'), t.id)
    expect(found?.moment.time).toBe('2040-07-18 03:00:00')
    expect(found?.trip.id).toBe(t.id)
    expect(dayTrip(teddy, 0)).toBeUndefined()
    expect(trips.filter((t) => t.moments.length === 1)).toHaveLength(59)
    expect(trips.filter((t) => t.start.slice(0, 10) !== t.moments.at(-1)?.day)).toHaveLength(27)
  })
})
describe('海图和时间轴的几何约束', () => {
  it.each([
    [320, 320],
    [390, 341],
    [470, 591],
    [542, 480],
    [682, 582],
    [714, 620],
    [715, 568],
    [755, 497],
    [806, 545],
    [960, 700],
    [1366, 638],
    [1620, 840],
  ])('宽度 %i 的 1046 组时间全部可见且顺序正确', (w, h) => {
    const errors: string[] = []
    let groups = 0
    for (const t of trips) {
      const screen = { w, h }
      const positions = chartPositions(t)
      const cameras = chartCameras(screen, positions)
      for (const a of [0, 1]) {
        const line = timeGeometry(screen, t, a)
        const occupied = [0, 1].map((lane) => line.labels.filter((g) => g.lane === lane))
        if (
          occupied.some((row) =>
            row.some(
              (g, i) => g.xShown > w - 17 || (i > 0 && g.xShown - row[i - 1].xShown < (w < 365 ? 35 : 38)),
            ),
          )
        )
          errors.push(t.id + ' 时间文字重叠')
        const slots = positions.marks.map((p) => line.stamps[p.group].x + p.lane * line.gap)
        if (
          !slots.every(
            (x, i) => Number.isFinite(x) && x >= line.left && x <= w - 10 && (!i || x - slots[i - 1] > 0),
          )
        )
          errors.push(t.id + ' 时间轴越界')
        for (const [i, g] of t.moments.entries()) {
          if (!a) groups++
          const scene = mapScene(
            cameras,
            positions,
            i,
            t.moments.map((_, k) => Number(k === i)),
            a,
          )
          if (scene.pins.length !== t.points.length) errors.push(t.id + ' 丢失到访')
          if (
            scene.pins.some(
              (p) =>
                !Number.isFinite(p.x + p.y) ||
                p.x <= 0 ||
                p.x >= w ||
                p.y <= 0 ||
                p.y >= h * (a ? 0.34 : 0.61),
            )
          )
            errors.push(t.id + ' 地点越界')
          if (
            scene.r &&
            scene.pins
              .filter((p) => p.group === i)
              .some((p) => Math.hypot(p.x - scene.anchor.x, p.y - scene.anchor.y) > scene.r + 1)
          )
            errors.push(g.time + ' 选中地点被遮住')
          if (w > 540 && !a) {
            const left = w - margin(w) - clamp(w * 0.29, w >= 715 ? 224 : 182, 392),
              bottom = h * 0.044 + clamp(h * 0.083, 52, 76) + 77
            if (
              scene.pins.some((p) => p.x + 4 >= left && p.y - 3 < bottom) ||
              (scene.r && scene.anchor.x + scene.r >= left && scene.anchor.y - scene.r < bottom)
            )
              errors.push(t.id + ' 与点阵重叠')
          }
        }
      }
    }
    expect(groups).toBe(1046)
    expect(errors.slice(0, 10)).toEqual([])
  })
})
describe('共享选择与表态试算', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('按记录顺序拖动补证时每一点均可重算，反向回零保留基准', () => {
    const s = useInvestigation()
    const original = materialGaps(s.query, s.options, simone)[0]
    const live = restorationPath(original, s.options)
    expect(live.steps).toHaveLength(46)
    expect(live.steps[0].gap).toBeCloseTo(-0.579, 3)
    expect(live.steps[17].gap).toBeCloseTo(-0.232, 3)
    expect(live.steps[45].gap).toBeCloseTo(0.139, 3)
    expect(live.steps[45].scored).toBe(35)
    const changes = live.steps.flatMap(({ gap }, i) => {
      const previous = live.steps[i - 1]?.gap
      return gap != null && previous != null && gap * previous < 0 ? [i] : []
    })
    expect(changes).toEqual([26, 28, 32])
    expect(live.steps[25].gap).toBeCloseTo(-0.008, 3)
    expect(live.steps[26].gap).toBeCloseTo(0.017, 3)
    for (let i = live.steps.length - 1; i >= 0; i--) {
      const selected = live.steps[i]
      const prefix = new Set(live.rows.slice(0, i).map((r) => r.stance_id))
      expect(selected.ids.every((id) => prefix.has(id))).toBe(true)
      expect(selected.ids.length).toBe(selected.scored)
    }
    expect(new Set(live.rows.map((r) => r.stance_id)).size).toBe(45)
    expect(live.steps.slice(1).every((step, i) => step.edge === live.rows[i])).toBe(true)
    expect(s.steps).toHaveLength(1)
  })
  it('同刻选择写入一次历史，切换、返回、恢复、重置不会改样本', () => {
    const d = useDesk()
    const store = useInvestigation()
    expect(d.cursor.value?.journey.id).toBe('trip_116')
    expect(store.state.focus).toBeNull()
    d.select(example, example.moments[3])
    expect(store.steps).toHaveLength(2)
    expect(store.state.highlight).toHaveLength(3)
    expect(store.summary.visits).toBe(1363)
    expect(store.marked('place', '30188848')).toBe('related')
    d.select(example, example.moments[1])
    const snapshot = store.capture('港务局')
    d.showVoice(example.person)
    expect(d.speech.value).toBe(true)
    d.showLog(example.person)
    expect(d.cursor.value?.moment.time).toBe('2040-06-01 07:39:00')
    d.selectPerson(simone)
    expect(d.name.value).toBe(simone)
    store.restore(snapshot)
    expect(d.cursor.value?.moment.time).toBe('2040-06-01 07:39:00')
    store.reset()
    expect(store.state).toEqual(initialView())
    expect(d.cursor.value?.moment.time).toBe('2040-06-01 13:00:00')
  })
  it('人员掠过可逆，选定表态保留地图时刻，换人结果独立', () => {
    const desk = useDesk(),
      store = desk.store
    desk.select(example, example.moments[1])
    const before = store.steps.length
    desk.peek.value = simone
    expect(desk.name.value).toBe(simone)
    expect(desk.voices.value).toHaveLength(45)
    expect(desk.cursor.value!.journey.person).toBe(simone)
    desk.peek.value = undefined
    expect(store.steps).toHaveLength(before)
    expect(desk.cursor.value!.moment.time).toContain('07:39')
    const r = desk.voices.value[5]
    desk.read(r)
    expect(desk.cursor.value!.moment.time).toContain('07:39')
    desk.select(example, example.moments[2])
    expect(desk.speaking.value?.stance_id).toBe(r.stance_id)
    store.setRoster(['Ed Helpsford', 'Seal', simone])
    expect(store.simulation!.after.gap).toBeCloseTo(0.49, 3)
    expect(store.current.rows).toHaveLength(174)
    expect(desk.cursor.value!.moment.time).toContain('11:00')
  })
  it('预览不属于当前来源的到访，不会篡改实际来源或偷偷补回', () => {
    const s = useInvestigation()
    s.chooseSource('FILAH')
    s.change('对照到访', visitPatch(example, example.moments[3], s.highlightScope))
    expect(s.state.recordId).toBeNull()
    expect(s.selection.hidden).toBe(3)
    expect(s.state.source).toBe('FILAH')
    expect(s.summary.visits).toBe(165)
    const now = resolvePassage(teddy, s.state)
    expect(now.journey.id).toBe(example.id)
    expect(now.index).toBe(3)
  })
  it('45 条中实际计入 35 条，只补 Simone 后的总体分差跨零，真实分母不变', () => {
    const s = useInvestigation()
    const rows = speakerRows(s.query, simone)
    const gap = materialGaps(s.query, defaultScoreOptions, simone)[0]
    expect(rows).toHaveLength(45)
    expect(gap.absent).toHaveLength(45)
    expect(gap.scored).toBe(35)
    expect(gap.before.gap).toBeCloseTo(-0.579, 3)
    expect(gap.after.gap).toBeCloseTo(0.139, 3)
    expect(s.current.rows.length).toBe(174)
    s.change('查表态', statementPatch(rows[0], s.highlightScope))
    expect(s.selected?.id).toEqual(rows[0].stance_id)
    s.applyFilters({ ...emptyFilters(), meeting: 13 })
    expect(speakerRows(s.query, simone)).toEqual([])
    expect(materialGaps(s.query, s.options, simone)[0].after.gap).toBeNull()
  })
})
