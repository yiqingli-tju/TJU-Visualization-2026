import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyFilters, useInvestigation } from '../src/shared/store'
import { db } from '../src/shared/data'

const teddy = 'Teddy Goldstein'
const swapped = ['Seal', 'Ed Helpsford', 'Simone Kat']

beforeEach(() => {
  setActivePinia(createPinia())
  const memory = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('共享选择与证据', () => {
  it('焦点只影响明细，显式筛选才改变分母，切源后保留对象', () => {
    const s = useInvestigation()
    s.focus(teddy)
    expect(s.records).toHaveLength(22)
    expect(s.records.every((r) => r.person === teddy)).toBe(true)
    expect(s.summary).toMatchObject({ stances: 174, trips: 342 })
    expect(s.current.gap).toBeCloseTo(0.142, 3)
    s.applyFilters({ ...emptyFilters(), members: [teddy] })
    expect(s.summary).toMatchObject({ stances: 22, trips: 43, visits: 223 })
    expect(s.current.gap).toBeCloseTo(-1.35)
    s.chooseSource('TROUT')
    expect(s.state.focus).toBe(teddy)
    expect(s.profiles).toMatchObject([{ name: teddy, stances: 22, trips: 1, visits: 6 }])
    s.applyFilters({ ...emptyFilters(), members: ['Seal'] })
    expect(s.state.focus).toBeNull()
    expect(s.records.every((r) => r.person === 'Seal')).toBe(true)
  })

  it('只有显式补证才显示缺失关系，空来源不会显示前一来源的记录', () => {
    const s = useInvestigation()
    s.chooseSource('union')
    s.change('查看缺失表态', { missing: true })
    expect(s.current.rows).toHaveLength(120)
    expect(s.records).toHaveLength(54)
    expect(s.records.every((r) => r.person === 'Tante Titan')).toBe(true)
    s.chooseSource('TROUT')
    expect(s.state.missing).toBe(false)
    s.focus(teddy)
    s.change('查看行程', { tab: 'trip', recordId: 'trip_116' })
    expect(s.selected?.id).toBe('trip_116')
    expect(s.visits).toHaveLength(6)
    s.chooseSource('FILAH')
    expect(s.records).toEqual([])
    expect(s.selected).toBeUndefined()
    expect(s.visits).toEqual([])
    s.change('查看缺失行程', { missing: true })
    expect(s.records).toHaveLength(43)
    expect(s.summary.trips).toBe(189)
  })

  it('锁住的是行程 ID，随来源重算可见到访，解除后恢复当前来源全集', () => {
    const s = useInvestigation()
    s.chooseSource('FILAH')
    s.toggleLock()
    s.change('核对无地点行程', { recordId: 'trip_0' })
    const lock = s.state.lock
    expect(lock?.ids).toHaveLength(189)
    expect(s.summary).toMatchObject({ trips: 189, visits: 165, tripsWithVisits: 129 })
    expect(s.selected?.id).toBe('trip_0')
    expect(s.visits).toEqual([])
    s.chooseSource('journalist')
    expect(s.state.lock).toEqual(lock)
    expect(s.summary).toMatchObject({ trips: 189, visits: 771, tripsWithVisits: 189 })
    expect(s.visits).toHaveLength(4)
    s.toggleLock()
    expect(s.summary).toMatchObject({ trips: 342, visits: 1363 })
    s.applyFilters({ ...emptyFilters(), from: '2041-01-01' })
    s.toggleLock()
    expect(s.state.lock).toBeNull()
    expect(s.records).toEqual([])
  })

  it('同一讨论按中文议题检索，切换来源只显示该方发言人', () => {
    const s = useInvestigation()
    s.applyFilters({ ...emptyFilters(), meeting: 7 })
    s.change('按议题搜索', { search: '住房' })
    expect(s.records).toHaveLength(6)
    s.chooseSource('TROUT')
    expect(s.records.map((r) => r.person)).toEqual(['Ed Helpsford', 'Ed Helpsford'])
    expect(s.summary.trips).toBe(18)
    s.chooseSource('FILAH')
    expect(s.records.map((r) => r.person)).toEqual(Array(4).fill('Simone Kat'))
  })

  it('切换后原记录不可见时，回退到首条可见记录，不带入上一来源的地点', () => {
    const s = useInvestigation()
    s.change('原记录', { tab: 'trip', recordId: 'trip_116' })
    expect(s.visits).toHaveLength(6)
    s.chooseSource('FILAH')
    expect(s.selected?.id).toBe(s.records[0].id)
    expect(s.selected?.id).toBe('trip_0')
    expect(s.visits).toEqual([])
    expect(s.selectionChanged).toBe(true)
    expect(s.capture('切换后').steps.at(-1)?.state.recordId).toBe('trip_0')
  })

  it('从详情聚焦或取消聚焦时保留选中的证据', () => {
    const s = useInvestigation()
    s.change('检索', { tab: 'trip', search: 'trip_116' })
    expect(s.selected?.id).toBe('trip_116')
    s.focus(teddy)
    expect(s.state.search).toBe('')
    expect(s.selected?.id).toBe('trip_116')
    s.focus(null)
    expect(s.selected?.id).toBe('trip_116')
  })

  it('越界焦点和非法记录不得绕过筛选，也不进入历史', () => {
    const s = useInvestigation()
    s.applyFilters({ ...emptyFilters(), members: [teddy] })
    const before = s.capture('原筛选').steps
    expect(() => s.focus('Simone Kat')).toThrow()
    expect(() => s.change('跨类型', { tab: 'stance', recordId: 'trip_0' })).toThrow()
    expect(() => s.change('记者版无补证', { missing: true })).toThrow()
    expect(s.steps).toEqual(before)
    expect(s.records.every((r) => r.person === teddy)).toBe(true)
  })
})

describe('模拟名单', () => {
  it('模拟按记者版取数，真实来源的样本、选择和证据保持不变', () => {
    const s = useInvestigation()
    s.chooseSource('TROUT')
    s.focus(teddy)
    const original = s.state
    const ids = s.current.ids
    s.setRoster(swapped)
    expect(s.simulation?.before.gap).toBeCloseTo(-0.579, 3)
    expect(s.simulation?.after.gap).toBeCloseTo(0.49, 3)
    expect(s.current.ids).toEqual(ids)
    expect(s.records).toHaveLength(22)
    expect(s.records.every((r) => r.person === teddy)).toBe(true)
    s.setRoster(null)
    expect(s.simulation).toBeNull()
    expect(s.state).toEqual(original)
  })

  it('真实与模拟共用计权、住房开关，单行业不足时返回不可比', () => {
    const s = useInvestigation()
    s.chooseSource('TROUT')
    s.setRoster(swapped)
    s.change('合并计权', { weighting: 'meeting' })
    expect(s.current.gap).toBeCloseTo(-0.661, 3)
    expect(s.simulation?.after.gap).toBeCloseTo(0.36, 3)
    s.change('排除住房', { excludeHousing: true })
    expect(s.current.gap).toBeCloseTo(-0.478, 3)
    expect(s.simulation?.after.gap).toBeCloseTo(0.454, 3)
    expect(s.current.rows).toHaveLength(54)
    s.applyFilters({ ...emptyFilters(), topic: 'affordable_housing' })
    expect(s.current.gap).toBeNull()
    expect(s.simulation?.after.gap).toBeNull()
  })
})

describe('历史和快照', () => {
  it('浏览器存储不可用时仍可手动导出、恢复名单与计权', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('拒绝读取')
      },
      setItem() {
        throw new Error('拒绝写入')
      },
    })
    const s = useInvestigation()
    s.chooseSource('FILAH')
    s.setRoster(swapped)
    s.change('合并并排除住房', { weighting: 'meeting', excludeHousing: true })
    expect(s.save('模拟')).toBe(false)
    const exported = JSON.stringify(s.capture('模拟'))
    s.reset()
    s.restore(JSON.parse(exported))
    expect(s.state.source).toBe('FILAH')
    expect(s.simulation?.after.gap).toBeCloseTo(0.454, 3)
    expect(s.current.gap).toBeCloseTo(0.558, 3)
  })

  it('撤回后可重新分支，重置和重新加载均可恢复锁定记录及其操作顺序', () => {
    const s = useInvestigation()
    s.chooseSource('FILAH')
    s.toggleLock()
    s.chooseSource('journalist')
    s.change('查看首条行程', { recordId: 'trip_0' })
    const history = s.steps
    expect(s.save('地点遗漏')).toBe(true)
    s.rewind(2)
    expect(s.summary.visits).toBe(165)
    s.reset()
    expect(s.steps).toHaveLength(4)
    expect(s.state.lock).toBeNull()
    setActivePinia(createPinia())
    const reloaded = useInvestigation()
    reloaded.restore(reloaded.saved[0])
    expect(reloaded.steps).toEqual(history)
    expect(reloaded.visits).toHaveLength(4)
    expect(reloaded.summary.visits).toBe(771)
    reloaded.forget(0)
    expect(reloaded.saved).toEqual([])
  })

  it('拒绝不兼容或无效快照，保留原调查状态', () => {
    const s = useInvestigation()
    s.chooseSource('union')
    const good = s.capture('并集')
    const invalid = [
      { ...good, version: 'wrong' },
      { ...good, steps: [] },
      ...[
        { source: 'other' },
        { focus: 'unknown' },
        { roster: ['Seal', 'Seal', teddy] },
        { source: 'journalist', missing: true },
        { focus: 'Seal', filters: { ...emptyFilters(), members: [teddy] } },
        { filters: { ...emptyFilters(), members: [teddy, teddy] } },
        { tab: 'stance', recordId: 'trip_0' },
        { tab: 'trip', recordId: 'trip_not_found' },
        { lock: { source: 'FILAH', ids: ['trip_0', 'trip_0'] } },
        { lock: { source: 'TROUT', ids: ['trip_0'] } },
        { lock: { source: 'FILAH', ids: ['trip_not_found'] } },
        { filters: { ...emptyFilters(), from: '2040-07-20', to: '2040-07-01' } },
      ].map((patch) => ({ ...good, steps: [{ label: '无效参数', state: { ...s.state, ...patch } }] })),
    ]
    for (const raw of invalid) {
      expect(() => s.restore(raw)).toThrow()
      expect(s.steps).toEqual(good.steps)
    }
  })
})

describe('通用选择模型', () => {
  const ferry = db.places.find((p) => p.name === 'Haacklee Ferry Terminal')!.place_id

  it('高亮一组对象不改变样本、分母和明细，切源后保留 ID', () => {
    const s = useInvestigation()
    s.select([{ kind: 'place', id: ferry }])
    expect(s.marked('place', ferry)).toBe('direct')
    expect(db.members.every((m) => s.marked('member', m.person_id) === 'related')).toBe(true)
    expect(s.summary).toMatchObject({ stances: 174, trips: 342, visits: 1363 })
    expect(s.current.gap).toBeCloseTo(0.142, 3)
    expect(s.records).toHaveLength(174)
    s.chooseSource('TROUT')
    expect(s.state.highlight).toEqual([{ kind: 'place', id: ferry }])
    expect(s.marked('member', 'Teddy Goldstein')).toBeNull()
    expect(s.marked('member', 'Seal')).toBe('related')
    s.chooseSource('FILAH')
    expect(s.selection.hidden).toBe(1)
    expect(s.marked('place', ferry)).toBeNull()
  })

  it('时间刷选标出当天到访与相关委员，并与筛选条件叠加', () => {
    const s = useInvestigation()
    s.brushTime(['2040-07-03 00:00:00', '2040-07-03 23:59:59'])
    expect(s.selection.brushed).toBe(35)
    expect(db.members.every((m) => s.marked('member', m.person_id) === 'related')).toBe(true)
    expect(s.summary.visits).toBe(1363)
    s.applyFilters({ ...emptyFilters(), members: ['Seal'] })
    expect(s.selection.brushed).toBeLessThan(35)
    expect(s.marked('member', 'Teddy Goldstein')).toBeNull()
    s.clearSelection()
    expect(s.selection.active).toBe(false)
  })

  it('切换单个对象、写入历史、可从快照恢复，非法对象被拒绝', () => {
    const s = useInvestigation()
    s.toggleSelect({ kind: 'member', id: 'Seal' })
    s.toggleSelect({ kind: 'topic', id: 'seafood_festival' })
    expect(s.state.highlight).toHaveLength(2)
    s.toggleSelect({ kind: 'member', id: 'Seal' })
    expect(s.state.highlight).toEqual([{ kind: 'topic', id: 'seafood_festival' }])
    expect(s.steps.map((x) => x.label).slice(-1)[0]).toContain('移出高亮')
    const snap = JSON.parse(JSON.stringify(s.capture('海鲜节')))
    s.reset()
    expect(s.state.highlight).toEqual([])
    s.restore(snap)
    expect(s.state.highlight).toEqual([{ kind: 'topic', id: 'seafood_festival' }])
    const before = s.steps.length
    expect(() => s.select([{ kind: 'place', id: 'not-a-place' }])).toThrow()
    expect(() => s.brushTime(['2040-07-04 00:00:00', '2040-07-03 00:00:00'])).toThrow()
    expect(s.steps).toHaveLength(before)
  })

  it('悬停只做临时联动，不进入历史', () => {
    const s = useInvestigation()
    const before = s.steps.length
    s.hover({ kind: 'member', id: 'Teddy Goldstein' })
    expect(s.isHovered('trip', 'trip_116')).toBe(true)
    expect(s.steps).toHaveLength(before)
    s.hover(null)
    expect(s.isHovered('trip', 'trip_116')).toBe(false)
  })

  it('口径开关进入共享状态，16 种口径的汇总随来源变化', () => {
    const s = useInvestigation()
    expect(s.robustness).toMatchObject({ total: 16, positive: 5, negative: 11 })
    s.change('每位委员等权', { memberEqual: true })
    expect(s.current.gap).toBeCloseTo(-0.157, 3)
    s.change('海鲜节计入两个行业', { seafood: 'both' })
    expect(s.current.gap).toBeCloseTo(-0.191, 3)
    s.chooseSource('TROUT')
    expect(s.robustness).toMatchObject({ positive: 0, negative: 16 })
    s.chooseSource('FILAH')
    expect(s.robustness).toMatchObject({ positive: 16, negative: 0 })
  })
})
