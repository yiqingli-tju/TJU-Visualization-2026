import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readdirSync } from 'node:fs'

const journal = resolve('docs/evolution')
const url = pathToFileURL(journal + '/index.html').href

test('设计复盘离线核对每轮原图，参照、放大、键盘和手机布局可用', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.goto(url)
  const rounds = page.locator('#phases button')
  const picture = page.locator('#after')
  await expect(rounds).toHaveCount(7)
  await expect(picture).toHaveAttribute('src', '演进/06/network.jpg')
  await page.locator('#right').click()
  await page.locator('#flip').click()
  await expect(page.locator('#caption')).toContainText('原文列表')
  await page.keyboard.press('Escape')
  await page.locator('#wipe').click()
  await page.locator('#slider').press('ArrowRight')
  await expect(page.locator('#slider')).toHaveValue('47')
  await page.locator('#pair').click()
  await page.setViewportSize({ width: 390, height: 844 })
  let count = 0
  for (let i = 0; i < 7; i++) {
    await rounds.nth(i).click()
    const names = readdirSync(resolve(journal, '演进', '0' + i)).filter((n) => n.endsWith('.jpg'))
    const list = await page.evaluate(() => {
      const pages = window as unknown as { oceanusRounds: { keys: string[] }[] }
      const selected = document.querySelector('#phases [aria-current=step] b')!
      return pages.oceanusRounds[Number(selected.textContent)].keys
    })
    expect(list.map((k) => k + '.jpg').sort()).toEqual(names.sort())
    const dimensions = await page.evaluate(
      async ({ i, list }) => {
        return Promise.all(
          list.map(async (key) => {
            const image = new Image()
            image.src = '演进/0' + i + '/' + key + '.jpg'
            await image.decode()
            return image.naturalWidth > 0 && image.naturalHeight > 0
          }),
        )
      },
      { i, list },
    )
    expect(dimensions.every(Boolean)).toBe(true)
    count += list.length
    await page
      .locator('#stage img')
      .evaluateAll((imgs: HTMLImageElement[]) => Promise.all(imgs.map((img) => img.decode())))
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  }
  expect(count).toBe(113)
  await page.selectOption('#other', 'overlay')
  await page.selectOption('#ref', '5')
  await page.reload()
  await expect(picture).toHaveAttribute('src', '演进/06/overlay.jpg')
  await expect(page.locator('#before')).toHaveAttribute('src', '演进/05/score.jpg')
  await page.locator('#cross summary').click()
  await page
    .locator('#cross img')
    .evaluateAll((imgs: HTMLImageElement[]) => Promise.all(imgs.map((img) => img.decode())))
  expect(errors).toEqual([])
})
