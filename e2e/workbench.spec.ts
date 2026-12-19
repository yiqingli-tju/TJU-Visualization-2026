import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const source = (p: Page, name: string) => p.locator('[data-source="' + name + '"]')
const person = (p: Page, name: string) => p.locator('[data-member="' + name + '"]')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const errors = new WeakMap<Page, string[]>()

async function highlightFerry(p: Page) {
  const place = p.locator('[data-place="Haacklee Ferry Terminal"]')
  await p.locator('.stops details').filter({ has: place }).locator('summary').click()
  await place.click()
}

test.beforeEach(async ({ page: p }) => {
  const issues: string[] = []
  errors.set(p, issues)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('request', (r) => {
    if (r.url().startsWith('http')) issues.push(r.url())
  })
  await p.goto(pathToFileURL(resolve('dist/index.html')).href)
  await expect(p.locator('.score-row')).toHaveCount(4)
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

test('材料切换、缺失证据和全局权重', async ({ page: p }) => {
  for (const [s, n, d] of [
    ['TROUT', '54', '−0.579'],
    ['FILAH', '78', '+0.776'],
    ['union', '120', '+0.170'],
    ['journalist', '174', '+0.142'],
  ]) {
    await source(p, s).click()
    await expect(p.locator('.score-row[aria-pressed=true]')).toContainText(d)
    await expect(p.locator('.record-controls')).toContainText(n + ' 条')
  }
  await button(p, '按人场合并').click()
  await expect(p.locator('[data-score=journalist]')).toContainText('−0.029')
  await p.getByLabel('排除住房议题').check()
  await expect(p.locator('[data-score=journalist]')).toContainText('+0.067')
  await source(p, 'union').click()
  await p.getByLabel('仅看记者版新增表态').check()
  await expect(p.locator('.record-controls')).toContainText('54 条')
  await expect(p.locator('.evidence')).toContainText('Tante Titan')
  await expect(p.locator('.evidence')).toContainText('补证对照')
})

test('聚焦 Teddy，切来源联动真实记录和原始证据', async ({ page: p }) => {
  await source(p, 'TROUT').click()
  await person(p, 'Teddy Goldstein').click()
  await expect(p.locator('.record-controls')).toContainText('22 条')
  await expect(p.locator('.focus-comparison')).toContainText('−1.350')
  await expect(p.locator('[data-score=TROUT]')).toContainText('−0.579')
  await button(p, '行程记录').click()
  await expect(p.locator('.record-controls')).toContainText('1 条')
  await expect(p.locator('.evidence')).toContainText('可见到访 6 条')
  await source(p, 'journalist').click()
  await expect(p.locator('.record-controls')).toContainText('43 条')
  await expect(p.locator('.evidence')).toContainText('Teddy Goldstein')
  await button(p, '时间').click()
  await expect(p.getByTestId('totals')).toContainText('143558')
  await button(p, '下一页').click()
  await expect(p.locator('.pages')).toContainText('7–12')
})

test('锁住 189 次行程，trip_0 补回 4 条到访，恢复快照', async ({ page: p }) => {
  await source(p, 'FILAH').click()
  await button(p, '锁定行程').click()
  // 第 6 场有会议节点，但没有委员参与边，不能算入出席场次。
  await expect(p.getByTestId('totals').locator('span')).toHaveText([
    '合计（场次去重）',
    '78',
    '11',
    '189',
    '165',
  ])
  await expect(p.locator('.activity-info')).toContainText('60 次')
  await expect(p.locator('.evidence')).toContainText('可见到访 0 条')
  await source(p, 'journalist').click()
  await expect(p.getByTestId('totals').locator('span')).toHaveText([
    '合计（场次去重）',
    '174',
    '13',
    '189',
    '771',
  ])
  await expect(p.locator('.stops summary')).toHaveCount(4)
  await expect(p.locator('.stops summary').filter({ hasText: '同刻' })).toHaveCount(2)
  await button(p, '保存快照').click()
  await p.getByLabel('快照名称').fill('行程证据')
  await button(p, '保存当前状态').click()
  const downloaded = p.waitForEvent('download')
  await button(p, '导出快照').click()
  const file = await (await downloaded).path()
  await button(p, '关闭').click()
  await button(p, '重置').click()
  await expect(p.locator('.stops')).toHaveCount(0)
  await button(p, '历史与快照').click()
  await p.locator('dialog[open] .seg button').last().click()
  await p.locator('input[type=file]').setInputFiles(file)
  await expect(p.locator('.stops summary')).toHaveCount(4)
  await expect(p.locator('.activity-info')).toContainText('锁定 189')
  await button(p, '解除锁定').click()
  await expect(p.getByTestId('totals')).toContainText('1363')
})

test('模拟与真实来源隔离，支持合并计权和退出', async ({ page: p }) => {
  await source(p, 'TROUT').click()
  await button(p, '模拟换人').click()
  await p.getByRole('button', { name: /试试 Teddy/ }).click()
  await button(p, '应用模拟').click()
  await expect(p.getByTestId('simulation')).toContainText('+0.490')
  await expect(p.locator('.record-controls')).toContainText('54 条')
  await button(p, '按人场合并').click()
  await expect(p.getByTestId('simulation')).toContainText('+0.360')
  await button(p, '退出模拟').click()
  await expect(p.getByTestId('simulation')).toHaveCount(0)
  await expect(p.locator('[data-score=TROUT]')).toContainText('−0.661')
})

test('议题和场次仅筛会议，查同一场住房辩论', async ({ page: p }) => {
  await button(p, '筛选条件').click()
  await p.getByLabel('议题', { exact: true }).selectOption('affordable_housing')
  await p.getByLabel('场次', { exact: true }).selectOption('7')
  await button(p, '应用筛选').click()
  await expect(p.locator('.record-controls')).toContainText('6 条')
  await expect(p.getByTestId('totals')).toContainText('1363')
  const input = p.getByLabel('搜索记录')
  await input.fill('affordable_housing_Meeting_7_Debate_Discussion')
  await input.press('Enter')
  await expect(p.locator('.rec-row')).toHaveCount(2)
  await source(p, 'TROUT').click()
  await expect(p.locator('.evidence')).toContainText('Ed Helpsford')
  await source(p, 'FILAH').click()
  await expect(p.locator('.evidence')).toContainText('Simone Kat')
  await expect(p.locator('.evidence')).toContainText('−1.00')
  await expect(p.locator('.score-row[aria-pressed=true]')).toContainText('不可比')
})

test('四个口径开关与 16 种口径汇总', async ({ page: p }) => {
  await expect(p.getByTestId('robustness')).toContainText('旅游较高 5 种、渔业较高 11 种')
  await p.getByLabel('每位委员等权').check()
  await expect(p.locator('[data-score=journalist]')).toContainText('−0.157')
  await expect(p.locator('.scope-toggles')).toContainText('纳入 4 人')
  await p.getByLabel('海鲜节两边都算').check()
  await expect(p.locator('[data-score=journalist]')).toContainText('−0.191')
  await source(p, 'TROUT').click()
  await expect(p.getByTestId('robustness')).toContainText('方向稳定：渔业较高')
  await source(p, 'FILAH').click()
  await expect(p.getByTestId('robustness')).toContainText('方向稳定：旅游较高')
})

test('从证据高亮一个地点，委员表同步标出相关委员，统计不变', async ({ page: p }) => {
  await button(p, '行程记录').click()
  await p.locator('[data-record=trip_0]').click()
  await highlightFerry(p)
  await expect(p.getByTestId('selection-chip')).toContainText('高亮')
  await expect(p.locator('[data-member][data-mark=related]')).toHaveCount(6)
  await expect(p.locator('[data-score=journalist]')).toContainText('+0.142')
  await expect(p.getByTestId('totals')).toContainText('1363')
  await source(p, 'FILAH').click()
  await expect(p.getByTestId('selection-chip')).toContainText('1 个在本来源不可见')
  await expect(p.locator('[data-member][data-mark]')).toHaveCount(0)
  await p.getByTestId('selection-chip').click()
  await expect(p.getByTestId('selection-chip')).toHaveCount(0)
})

test('锁定 FILAH 行程后，码头高亮只关联锁定样本内的三人', async ({ page: p }) => {
  await source(p, 'FILAH').click()
  await button(p, '锁定行程').click()
  await source(p, 'journalist').click()
  await expect(p.locator('.activity-info')).toContainText('锁定 189')
  await p.locator('[data-record=trip_0]').click()
  await highlightFerry(p)
  const related = p.locator('[data-member][data-mark=related]')
  await expect(related).toHaveCount(3)
  for (const name of ['Simone Kat', 'Carol Limpet', 'Seal']) {
    await expect(person(p, name)).toHaveAttribute('data-mark', 'related')
  }
  await expect(p.getByTestId('totals').locator('span').last()).toHaveText('771')
  await button(p, '解除锁定').click()
  await expect(related).toHaveCount(6)
})

test('并集补证可以高亮 Tante，但不改变并集样本和分差', async ({ page: p }) => {
  await source(p, 'union').click()
  const extra = p.getByLabel('仅看记者版新增表态')
  await extra.check()
  await expect(p.locator('.evidence .record-title')).toContainText('Tante Titan')
  await button(p, '高亮相关').click()
  await expect(p.locator('[data-record][aria-pressed=true]')).toHaveAttribute('data-mark', 'direct')
  await expect(person(p, 'Tante Titan')).toHaveAttribute('data-mark', 'related')
  await expect(p.locator('[data-score=union]')).toContainText('+0.170')
  await expect(p.locator('.record-controls')).toContainText('54 条')
  await extra.uncheck()
  await expect(p.locator('.record-controls')).toContainText('120 条')
  await expect(p.locator('[data-member][data-mark]')).toHaveCount(0)
})

test('只选海鲜节时区分零分差与不可比，不误报方向改变', async ({ page: p }) => {
  await button(p, '筛选条件').click()
  await p.getByLabel('议题', { exact: true }).selectOption('seafood_festival')
  await button(p, '应用筛选').click()
  const summary = p.getByTestId('robustness')
  await expect(summary).toContainText('所有可比口径下两行业相等')
  await expect(summary).toContainText('相等 8 种、不可比 8 种')
  await expect(p.locator('[data-score=journalist]')).toContainText('不可比')
  await p.getByLabel('海鲜节两边都算').check()
  await expect(p.locator('[data-score=journalist]')).toContainText('0.000')
  await expect(summary).toContainText('相等 8 种、不可比 8 种')
})

test('第 10 场两行业各有评分，Carol 和 Ed 无人同时具备两侧记录', async ({ page: p }) => {
  await button(p, '筛选条件').click()
  await p.getByRole('checkbox', { name: 'Carol Limpet' }).check()
  await p.getByRole('checkbox', { name: 'Ed Helpsford' }).check()
  await p.getByLabel('场次', { exact: true }).selectOption('10')
  await button(p, '应用筛选').click()
  await expect(p.locator('[data-score=journalist]')).toContainText('−0.500')
  await p.getByLabel('每位委员等权').check()
  await expect(p.locator('[data-score=journalist]')).toContainText('不可比')
  await expect(p.locator('.scores')).toContainText('没有委员同时具备两行业的有效评分')
})

test('模拟名单与原名单分别标明实际计入人数', async ({ page: p }) => {
  await p.getByLabel('每位委员等权').check()
  await button(p, '模拟换人').click()
  for (const name of ['Seal', 'Ed Helpsford']) await p.getByRole('checkbox', { name }).uncheck()
  for (const name of ['Carol Limpet', 'Tante Titan']) await p.getByRole('checkbox', { name }).check()
  await expect(p.getByTestId('participation')).toContainText('实际计入 1 / 3 人')
  await expect(p.getByTestId('participation-before')).toContainText('实际计入 3 / 3 人')
  await button(p, '应用模拟').click()
  const result = p.getByTestId('simulation')
  await expect(result).toContainText('−1.350')
  await expect(result).toContainText('原名单实际计入 3 / 3 人')
  await expect(result).toContainText('模拟名单实际计入 1 / 3 人')
  await expect(result).toContainText('未计入 Carol、Tante')
  await expect(p.getByTestId('robustness')).toContainText('记者版')
  await expect(p.locator('.scope-toggles')).toContainText('纳入 4 人')
})

test('旧快照保存后刷新不重复，删除后再刷新不恢复', async ({ page: p }) => {
  await p.evaluate(() => {
    const version = 'oceanus:d60817f:v1'
    const state = {
      source: 'FILAH',
      focus: null,
      lock: null,
      roster: null,
      weighting: 'record',
      excludeHousing: false,
      tab: 'stance',
      activityMode: 'counts',
      missing: false,
      search: '',
      recordId: null,
      filters: { members: [], topic: '', meeting: 0, from: '', to: '', place: '' },
    }
    const legacy = { version, name: '旧调查', createdAt: 1, steps: [{ label: '渔业方', state }] }
    localStorage.setItem(version + ':snapshots', JSON.stringify([legacy]))
  })
  await p.reload()
  await button(p, '保存快照').click()
  await button(p, '恢复').click()
  await expect(p.locator('.record-controls')).toContainText('78 条')
  await button(p, '保存快照').click()
  await p.getByLabel('快照名称').fill('新调查')
  await button(p, '保存当前状态').click()
  await p.reload()
  await button(p, '保存快照').click()
  await expect(p.locator('.saved strong')).toHaveText(['新调查', '旧调查'])
  const remove = p.locator('.saved').filter({ hasText: '旧调查' }).getByRole('button', { name: '删除快照' })
  await remove.click()
  await remove.click()
  await p.reload()
  await button(p, '保存快照').click()
  await expect(p.locator('.saved strong')).toHaveText(['新调查'])
})

test('手机宽度与小屏电脑均可点选，页面没有横向溢出', async ({ page: p }) => {
  for (const width of [320, 390, 768, 945, 1024, 1280]) {
    await p.setViewportSize({ width, height: 840 })
    await source(p, 'TROUT').click()
    await expect(p.locator('.record-controls')).toContainText('54 条')
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})
