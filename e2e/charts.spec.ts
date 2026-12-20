import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const url = pathToFileURL(resolve('dist/index.html')).href
const logs = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page: p }) => {
  const errors: string[] = []
  logs.set(p, errors)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await p.goto(url)
  await expect(p.locator('[data-waterfall]')).toBeVisible()
})
test.afterEach(async ({ page: p }) => expect(logs.get(p)).toEqual([]))
const click = (p: Page, locator: string) => p.locator(locator).click()
const exact = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test('委员分差的两端与实际记录相连。可补回当前未收录的一人，且不改分母', async ({ page: p }) => {
  await click(p, '[data-source=TROUT]')
  await click(p, '[data-overview=members]')
  await expect(p.locator('[data-person-line]')).toHaveCount(6)
  await expect(p.locator('[data-rating]')).toHaveCount(105)
  await expect(p.locator('[data-person-line="Carol Limpet"] .gap')).toHaveText('缺渔业')
  await expect(p.locator('[data-person-line="Teddy Goldstein"] .gap')).toHaveText('−1.350')
  await click(p, '[data-person-action="Simone Kat"]')
  await expect(p.locator('[data-shift="Simone Kat"]')).toHaveText('+0.717')
  await expect(p.locator('[data-step-difference]')).toContainText('+0.139')
  await expect(p.locator('[data-order-range]')).toContainText('6 种可比顺序中有 6 种跨零')
  await expect(p.locator('.record-controls')).toContainText('45 条')
  await click(p, '[data-overview=coverage]')
  await expect(p.locator('[data-score=TROUT]')).toContainText('−0.579')
})
test('查看全部补证次序、调整路径、切换样本与计权，三种图同一份记录', async ({ page: p }) => {
  await click(p, '[data-restore=TROUT]')
  await click(p, '[data-restore-chart=orders]')
  await expect(p.locator('[data-order]')).toHaveCount(6)
  await expect(p.locator('[data-order] .flip')).toHaveCount(6)
  await click(p, '[data-order="Tante Titan|Carol Limpet|Simone Kat"]')
  await expect(p.locator('[data-addition]').first()).toHaveAttribute('data-addition', 'Tante Titan')
  await expect(p.locator('[data-shift="Simone Kat"]')).toHaveText('+0.464')
  await click(p, '[data-addition="Simone Kat"]')
  await click(p, '[data-bridge-weight=meeting]')
  await expect(p.locator('[data-addition]').last()).toContainText('−0.029')
  await click(p, '[data-restore-chart=curve]')
  await expect(p.locator('[data-addition]').last()).toContainText('−0.029')
  await expect(p.locator('.record-controls')).toContainText('45 条')
  await click(p, '[data-restore=union]')
  await click(p, '[data-restore-chart=orders]')
  await expect(p.locator('[data-order]')).toHaveCount(1)
})
test('跨源交集按记录类型分别对齐，同组翻页不改变 1129 条高亮', async ({ page: p }) => {
  for (const [kind, rows] of [
    ['stance', [12, 42, 66, 54]],
    ['trip', [13, 5, 176, 148]],
    ['visit', [7, 69, 158, 1129]],
  ] as const) {
    await click(p, '[data-align-kind=' + kind + ']')
    await expect(p.locator('[data-align-group] strong')).toHaveText(rows.map(String))
  }
  await click(p, '[data-align-group="00"]')
  await click(p, '[data-scale=share]')
  await expect(p.locator('[data-band-count]')).toContainText('910')
  await exact(p, '后一组事件').click()
  await expect(p.getByTestId('selection-chip')).toContainText('1129 个对象')
  const r = p.locator('[data-event-id]').first()
  const v = await r.getAttribute('data-event-id')
  await r.click()
  await click(p, '[data-align-trace]')
  await expect(p.locator('.stops details[open] code')).toHaveText(v!)
})
test('第七场按 ID 对齐，切换来源核对委员与组织，保留焦点和原文', async ({ page: p }) => {
  const id = 'heritage_walking_tour_Meeting_7_Discussion|Simone Kat|0'
  await click(p, '[data-bin="6"]')
  await click(p, '[data-event-id="' + id + '"]')
  await expect(p.locator('[data-event-copy]')).toContainText('仅渔业方')
  await click(p, '[data-align-actors]')
  await expect(p.locator('[data-actor-match]')).toContainText('评分不同')
  await expect(p.locator('[data-actor-item]')).toHaveCount(16)
  await expect(p.locator('[data-actor-path].on')).toHaveCount(3)
  for (const [k, n] of [
    ['TROUT', 1],
    ['FILAH', 2],
    ['journalist', 3],
  ] as const) {
    await click(p, '[data-actor-source=' + k + ']')
    await expect(p.locator('[data-actor-coverage]')).toContainText(n + ' / 3')
    await expect(p.locator('[data-actor-path].on.absent')).toHaveCount(3 - n)
  }
  await click(p, '[data-companion]')
  await expect(p.locator('[data-actor-coverage]')).toContainText('计划')
  await click(p, '[data-companion]')
  await click(p, '[data-actor-align]')
  await expect(p.locator('[data-event-copy]')).toContainText(id)
})
test('移动端可到最后一场，证据位置和浏览器横向范围正确', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 820 })
  await exact(p, '全部调查章节').click()
  await click(p, '[data-chapter=alignment-room]')
  const later = exact(p, '更晚的时段')
  for (let i = 0; i < 4 && (await later.isEnabled()); i++) await later.click()
  await click(p, '[data-bin="15"]')
  await expect(p.locator('[data-event-copy]')).toContainText('第 16 场')
  await click(p, '[data-actor-open]')
  await expect(p.locator('[data-actor-item]')).toHaveCount(16)
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})
test('逐步补证、暂不补某议题、仅补一组，沿相同 ID 追到同项组织', async ({ page: p }) => {
  await click(p, '[data-restore=TROUT]')
  await click(p, '[data-restore-chart=detail]')
  await expect(p.locator('[data-fragment]')).toHaveCount(11)
  await expect(p.locator('[data-fragment][data-flip=true]')).toHaveCount(2)
  await expect(p.locator('[data-result]')).toContainText('−0.061')
  await click(p, '[data-experiment=only]')
  await expect(p.locator('[data-fragment][data-flip=true]')).toHaveCount(0)
  await click(p, '[data-experiment=omit]')
  await click(p, '[data-fragment=affordable_housing]')
  await expect(p.locator('[data-result]')).toContainText('−0.014')
  await click(p, '[data-division=meeting]')
  await expect(p.locator('[data-fragment][data-flip=true]')).toHaveAttribute('data-fragment', '7')
  await click(p, '[data-division=record]')
  await expect(p.locator('[data-fragment-summary]')).toContainText('45 组可比')
  await exact(p, '下一组拆分记录').click()
  await p.locator('[data-fragment]').first().click()
  await click(p, '[data-division=topic]')
  await click(p, '[data-fragment=heritage_walking_tour]')
  await click(p, '[data-fragment-align]')
  await expect(p.getByTestId('selection-chip')).toContainText('11 个对象')
  await expect(p.locator('[data-event-copy]')).toContainText('Simone')
  await click(p, '[data-align-actors]')
  await expect(p.locator('[data-actor-edge]')).toHaveCount(3)
  await expect(p.locator('[data-score=journalist]')).toContainText('+0.142')
})
test('三轨螺旋定位 125 天、排除修正年份和回到相同到访', async ({ page: p }) => {
  await click(p, '[data-layout=week]')
  await click(p, '[data-weekday="2"]')
  await expect(p.locator('[data-spiral-day]')).toHaveCount(125)
  await expect(p.locator('[data-week-fraction]')).toHaveText('40.5%')
  await expect(p.locator('[data-week-summary]')).toContainText('552 / 1363')
  await expect(p.locator('[data-week-day]')).toContainText('2040-07-17')
  await click(p, '[data-year-mode=original]')
  await expect(p.locator('[data-week-fraction]')).toHaveText('13.9%')
  await expect(p.locator('[data-week-summary]')).toContainText('112 / 807')
  await click(p, '[data-year-mode=corrected]')
  await expect(p.locator('[data-week-summary]')).toContainText('440 / 556')
  await click(p, '[data-year-mode=all]')
  await exact(p, '前一天').click()
  await expect(p.locator('[data-week-day]')).toContainText('2040-07-16')
  await exact(p, '后一天').click()
  await click(p, '[data-spiral-open]')
  await expect(p.getByTestId('selection-chip')).toContainText('44 个对象')
  await expect(p.locator('[data-event-copy]')).toContainText('07-17')
})
test('七步专题在投影尺寸下使用页眉，原调查与七步示例互不覆盖', async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 })
  await click(p, '[data-cover="FILAH|Carol Limpet"]')
  await click(p, '[data-feature-start]')
  const labels = ['比较', '瀑布', '换序', '拆分', '对齐', '同项', '原话']
  const probes = [
    '[data-person-action="Simone Kat"]',
    '[data-addition="Simone Kat"]',
    '[data-order]',
    '[data-fragment-trace]',
    '[data-align-actors]',
    '[data-actor-trace]',
    '.evidence summary',
  ]
  for (const [i, probe] of probes.entries()) {
    if (i) await click(p, '[data-guide-next]')
    await expect(p.getByTestId('guide-step')).toContainText(i + 1 + ' / 7')
    await expect(p.locator('#feature-rail [data-guide-index][aria-current]')).toHaveText(labels[i])
    const ok = await p
      .locator(probe)
      .last()
      .evaluate((node) => {
        const r = node.getBoundingClientRect()
        return (
          r.top >= document.querySelector('.active-filters')!.getBoundingClientRect().bottom - 1 &&
          r.bottom <= innerHeight
        )
      })
    expect(ok, labels[i]).toBe(true)
  }
  await expect(p.locator('[data-record][aria-pressed=true]')).toHaveAttribute(
    'data-record',
    'heritage_walking_tour_Meeting_7_Discussion|Simone Kat|0',
  )
  await click(p, '[data-guide-back]')
  await expect(p.locator('[data-score=FILAH]')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('[data-member="Carol Limpet"]')).toHaveAttribute('aria-pressed', 'true')
  await click(p, '[data-guide-start]')
  await expect(p.locator('[data-guide-index]')).toHaveCount(8)
})
test('两个直接入口和还原初始调查', async ({ page: p }) => {
  await p.goto(url + '#simone')
  await expect(p.locator('[data-guide-index]')).toHaveCount(7)
  await exact(p, '重置').click()
  await p.goto(url + '#weekly/night')
  await expect(p.locator('.week')).toBeVisible()
  await expect(p.locator('.workbook')).toHaveAttribute('data-skin', 'night')
  // 直接进入的推荐日期也必须稳定。不能在切换年份时自动改看另一星期。
  await expect(p.locator('[data-week-day]')).toContainText('2040-07-17')
  await click(p, '[data-year-mode=original]')
  await expect(p.locator('[data-week-day]')).toContainText('2040-07-17')
  await expect(p.locator('[data-week-fraction]')).toHaveText('13.9%')
  await expect(p.locator('[data-week-summary]')).toContainText('周日')
  await expect(p.locator('[data-no-week-data]')).toContainText('旅游方没有符合条件的记录')
  await click(p, '[data-align-kind=trip]')
  await expect(p.locator('[data-week-day]')).toContainText('2040-07-17')
  await click(p, '[data-align-kind=visit]')
  await expect(p.locator('[data-week-fraction]')).toHaveText('13.9%')
  await click(p, '[data-actor-open]')
  await click(p, '[data-feature-start]')
  await click(p, '[data-guide-index="5"]')
  await click(p, '[data-guide-back]')
  await expect(p.locator('[data-year-mode=original]')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('[data-actor-item]')).toHaveCount(16)
})
