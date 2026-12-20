import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readdirSync } from 'node:fs'
const folder = resolve('docs/evolution/charts')

test('第二册可离线对照八轮图表、切换实拍并从地址恢复', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.goto(pathToFileURL(folder + '/index.html').href)
  const buttons = page.locator('#timeline button')
  await expect(buttons).toHaveCount(8)
  const pictures = page.locator('#board img')
  let count = 0
  await page.setViewportSize({ width: 390, height: 844 })
  for (let i = 0; i < 8; i++) {
    const round = String(i + 7).padStart(2, '0')
    await buttons.nth(i).click()
    await pictures.evaluateAll((images: HTMLImageElement[]) => Promise.all(images.map((im) => im.decode())))
    const names = readdirSync(folder + '/rounds/' + round)
      .filter((n) => n.endsWith('.jpg'))
      .sort()
    const slugs = await page
      .locator('#views option')
      .evaluateAll((options: HTMLOptionElement[]) => options.map((o) => o.value + '.jpg').sort())
    expect(names).toEqual(slugs)
    const decoded = await page.evaluate(
      async ({ round, names }) => {
        const success = await Promise.all(
          names.map(async (file) => {
            const img = new Image()
            img.src = 'rounds/' + round + '/' + file
            await img.decode()
            return img.naturalWidth > 0
          }),
        )
        return success.every(Boolean)
      },
      { round, names },
    )
    expect(decoded).toBe(true)
    count += names.length
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  }
  expect(count).toBe(127)
  await page.locator('#wipe').click()
  await page.locator('#seam').press('ArrowRight')
  await expect(page.locator('#seam')).toHaveValue('51')
  await page.locator('#zoom').click()
  await page.locator('#other').click()
  await expect(page.locator('#large')).toHaveAttribute('src', /13\/story1366-2\.jpg$/)
  await page.keyboard.press('Escape')
  await page.selectOption('#views', 'story390-3')
  await page.reload()
  await expect(page.locator('#views')).toHaveValue('story390-3')
  await expect(page.locator('#now')).toHaveAttribute('src', /14\/story390-3\.jpg$/)
  expect(errors).toEqual([])
})
