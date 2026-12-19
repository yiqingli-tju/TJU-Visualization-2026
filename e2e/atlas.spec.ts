import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const index = pathToFileURL(resolve('dist/index.html')).href

test('来源关系图与材料同步，点补证进入 54 条记录', async ({ page }) => {
  await page.goto(index)
  const selected = page.locator('[data-filament].hot')
  await expect(selected).toHaveCount(54)
  for (const [source, num] of [
    ['FILAH', 78],
    ['TROUT', 54],
    ['union', 120],
  ] as const) {
    await page.locator('[data-source="' + source + '"]').click()
    await expect(selected).toHaveCount(num)
  }
  await page.locator('[data-bucket="journalist"]').click()
  await expect(page.locator('.record-controls')).toContainText('54 条')
  await expect(page.locator('.evidence')).toContainText('Tante Titan')
})

test('环带反向刷选与直线刷选高亮相同的到访，换图保留状态', async ({ page }) => {
  await page.goto(index + '#activities/night')
  const dialog = page.locator('dialog.oa')
  const read = () =>
    dialog
      .locator('[data-city]')
      .evaluateAll((nodes) =>
        nodes.map((el) => [el.getAttribute('data-city'), el.querySelector('rect + text')?.textContent]),
      )
  await expect(dialog.locator('[data-orbit]')).toHaveCount(6)
  const face = await dialog.locator('.dial').boundingBox()
  for (const i of [96, 94]) {
    const angle = ((16 + ((i + 0.5) * 328) / 125) * Math.PI) / 180
    await page.mouse.move(
      face!.x + face!.width * (0.5 + Math.sin(angle) * 0.4),
      face!.y + face!.height * (0.5 - Math.cos(angle) * 0.4),
      { steps: i === 96 ? 1 : 6 },
    )
    if (i === 96) await page.mouse.down()
  }
  await page.mouse.up()
  await expect(dialog.locator('.dial-read')).toContainText('07.03 – 07.05')
  const result = await read()
  expect(result.some(([, n]) => n)).toBeTruthy()
  await dialog.getByRole('button', { name: '纸上海图' }).click()
  await expect(dialog.locator('.time-lanes')).toContainText('07.03')
  await dialog.getByRole('button', { name: '清除时间刷选' }).click()
  const area = await dialog.locator('[data-track]').first().boundingBox()
  const move = (idx: number) => page.mouse.move(area!.x + area!.width * ((idx + 0.5) / 125), area!.y + 12)
  await move(94)
  await page.mouse.down()
  await move(96)
  await page.mouse.up()
  await expect.poll(read).toEqual(result)
})

test('每条参与记录一个符号，行末连接出行排名和证据', async ({ page }) => {
  await page.goto(index + '#activities/meetings/paper')
  await expect(page.locator('[data-event-dot]')).toHaveCount(174)
  await expect(page.locator('[data-duration="Tante Titan"]')).toContainText('7,609')
  const row = await page.locator('[data-meeting-cell="Tante Titan|8"]').boundingBox()
  const total = await page.locator('[data-rank-start="Tante Titan"]').boundingBox()
  expect(Math.abs(row!.y + row!.height / 2 - total!.y - total!.height / 2)).toBeLessThan(2)
  await page.locator('[data-meeting-cell="Tante Titan|8"]').click()
  await expect(page.getByTestId('meeting-evidence')).toContainText('Tante Titan')
  await page.getByRole('button', { name: '讨论与计划', exact: true }).click()
  await expect(page.locator('[data-meeting-cell]')).toHaveCount(96)
})

test('缩窄后地图和时间外环保持同心', async ({ page }) => {
  await page.goto(index + '#activities/night')
  for (const width of [390, 626, 920, 1140]) {
    await page.setViewportSize({ width, height: 844 })
    await expect
      .poll(
        async () => {
          const a = await page.locator('.dial').boundingBox()
          const b = await page.locator('.ocean-map').boundingBox()
          return (
            Math.abs(a!.y + a!.height / 2 - b!.y - b!.height / 2) +
            Math.abs(a!.x + a!.width / 2 - b!.x - b!.width / 2)
          )
        },
        { timeout: 900 },
      )
      .toBeLessThan(1)
    expect(await page.locator('dialog.oa').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  }
})

test('卷动至委员章节，悬停和聚焦都能读到同一个人的地图', async ({ page }) => {
  await page.goto(index)
  const row = page.locator('[data-member="Tante Titan"]')
  await row.hover()
  await expect(page.locator('.map-caption')).toContainText('116')
  await row.click()
  await page.mouse.move(0, 0)
  await expect(page.locator('.map-caption')).toContainText('Tante Titan')
  await expect(page.locator('.record-controls')).toContainText('54 条')
  await page.getByRole('button', { name: '展开活动图谱', exact: true }).click()
  await page.getByRole('button', { name: '按地点', exact: true }).click()
  await page.setViewportSize({ width: 1300, height: 825 })
  await page.locator('[data-map-place="Haacklee Ferry Terminal"]').click()
  await expect(page.getByTestId('place-hits')).toContainText('120')
})

test('窄屏仅有一套来源选择，后几场保留姓名，对照图的控件避开城市', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 844 })
  await page.goto(index)
  await expect(page.locator('[data-source]')).toHaveCount(4)
  await expect(page.locator('.active-filters [data-source]')).toHaveCount(4)
  await page.goto(index + '#activities/meetings/night')
  const scroller = page.locator('.board-scroll')
  const name = page.locator('.mname').first()
  const x = (await name.boundingBox())!.x
  await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth))
  await expect.poll(async () => Math.abs((await name.boundingBox())!.x - x)).toBeLessThan(2)
  await page.getByRole('button', { name: '遗漏对照', exact: true }).click()
  const zoom = page.locator('.ocean-map .zoom')
  await expect(zoom).toBeVisible()
  await expect
    .poll(async () =>
      zoom.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return [...document.querySelectorAll('.city-name')].every((label) => {
          const r = label.getBoundingClientRect()
          return r.top >= rect.bottom || r.bottom <= rect.top || r.right <= rect.left || r.left >= rect.right
        })
      }),
    )
    .toBe(true)
})
