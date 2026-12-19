// Capture the production file in an isolated browser. Default output stays outside version control.
import { chromium, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as fs from 'node:fs'
const W = 1350,
  H = 1284
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
const page = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1.4,
  offline: true,
  reducedMotion: 'reduce',
  locale: 'zh-CN',
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
const btn = async (name) => page.getByRole('button', { name, exact: true }).click()
const click = async (selector) => page.locator(selector).click()
const settle = async () => {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}
const jump = async (id) => {
  await page.locator('#' + id).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await settle()
}
const view = async () => {
  await page.goto('about:blank')
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.locator('.score-row').first().waitFor({ state: 'attached' })
  await settle()
}
try {
  const dest = resolve(process.argv[2] || 'test-results/investigations')
  for (const key of ['snapshots', 'evidence']) fs.mkdirSync(dest + '/' + key, { recursive: true })
  const exportFile = async (key, title) => {
    await btn('保存快照')
    await page.getByLabel('快照名称', { exact: true }).fill(title)
    await btn('保存当前状态')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '导出快照', exact: true }).first().click(),
    ])
    const file = dest + '/snapshots/' + key + '.json'
    await download.saveAs(file)
    const d = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (d.name !== title) throw Error(d.name)
    console.log('exported', key, d.steps.length)
    await btn('关闭')
  }
  const fig = async (key, id, sub) => {
    await page.mouse.move(0, 0)
    if (id) await jump(id)
    await settle()
    const target = sub ? page.locator(sub) : id ? page.locator('#' + id) : null
    const rect = target ? await target.boundingBox() : { x: 0, y: 0, width: W, height: H }
    if (rect.y < 0 || rect.y + rect.height > H + 1) throw Error(key + ' ' + JSON.stringify(rect))
    const margin = Math.min(34, rect.x, W - rect.x - rect.width)
    await page.screenshot({
      path: dest + '/evidence/' + key + '.jpg',
      type: 'jpeg',
      quality: 96,
      animations: 'disabled',
      clip: { ...rect, x: rect.x - margin, width: rect.width + margin * 2 },
    })
    console.log(key, Math.round(rect.width), Math.round(rect.height))
  }
  await view()
  await fig('home', 'origin')
  await fig('cover', 'origin', '.filaments')
  await click('[data-source=TROUT]')
  await fig('a1-sources', 'scores-room')
  await click('[data-cover="TROUT|Teddy Goldstein"]')
  await exportFile('01-coverage', 'Q1 旅游方与 Teddy 的 22 条参与')
  await view()
  await click('[data-restore-chart="curve"]')
  await click('[data-restore="TROUT"]')
  await click('[data-addition="Simone Kat"]')
  await fig('a3-order', 'restore-room')
  await exportFile('02-restore', 'Q3 先补 Simone 的 45 条参与')
  await click('[data-priority="Carol Limpet"]')
  await click('[data-addition="Carol Limpet"]')
  await fig('a3-carol', 'restore-room')
  await exportFile('03-reorder', 'Q3 先补 Carol，比较首次跨零')
  await view()
  await click('[data-pair="memberEqual-0"]')
  await fig('a3-spec', 'rules-room')
  await click('[data-spec="1000"]')
  await fig('a3-meeting', 'rules-room')
  await exportFile('04-meeting', 'Q3 记者版按人场合并')
  await view()
  await click('[data-source=FILAH]')
  await fig('a3-filah', 'restore-room')
  await view()
  await click('[data-source=union]')
  await click('[data-addition="Tante Titan"]')
  await fig('a3-union', 'restore-room')
  await view()
  await click('[data-profile="Teddy Goldstein"]')
  await fig('c4-profile', 'people-room')
  await click('[data-delta-zone="tourism"]')
  await fig('c4-teddy', 'people-room')
  await exportFile('05-teddy', 'Q4 Teddy 的新增旅游区到访')
  await click('[data-show-visit]')
  await fig('c4-trip', 'evidence-room')
  await view()
  await click('[data-rank-mode="rate"]')
  await fig('c4-rank', 'sampling-room')
  await click('[data-omission="Simone Kat"]')
  await exportFile('06-simone', 'Q4 渔业方遗漏 Simone 的到访')
  await view()
  await click('[data-phrase="0"]')
  await fig('c4-phrase', 'voices-room')
  await exportFile('07-phrase', 'Q4 一条理由跨八场出现 34 次')
  await click('[data-trace-voice]')
  await click('[data-limit-records]')
  await fig('c4-verbatim', 'evidence-room')
  await view()
  await click('[data-debate]')
  await fig('c4-debate', 'voices-room')
  await exportFile('08-debate', 'Q4 第七场住房辩论')
  await view()
  await click('[data-source=TROUT]')
  await click('[data-swap="Teddy Goldstein|Simone Kat"]')
  await fig('c5-swap', 'rosters-room')
  await exportFile('09-swap', 'Q5 换入 Simone，逐条等权')
  await fig('c5-linked', 'scores-room')
  await btn('切换夜航')
  await click('[data-all-trials]')
  await fig('c5-all', 'rosters-room')
  await btn('切换纸上海图')
  await page.getByRole('button', { name: /^单人替换/ }).click()
  await click('[data-trial-weight=meeting]')
  await fig('c5-merged', 'rosters-room')
  await exportFile('10-merged', 'Q5 换入 Simone，合并人场')
  await click('[data-trial-housing]')
  await fig('c5-housing', 'rosters-room')
  await view()
  await click('[data-trial-equality]')
  await click('[data-all-trials]')
  await click('[data-trio="Carol Limpet|Tante Titan|Teddy Goldstein"]')
  await fig('c5-paired', 'rosters-room')
  await exportFile('11-paired', 'Q5 名单有三人，实际计入一人')
  await view()
  await click('[data-phrase="0"]')
  await btn('切换夜航')
  await fig('c4-network-dark', 'voices-room')
  await view()
  await btn('切换夜航')
  await fig('a3-night', 'restore-room')
  await btn('切换纸上海图')
  await click('[data-guide-start]')
  await click('[data-guide-index="3"]')
  await click('[data-guide-index="5"]')
  await click('[data-guide-index="6"]')
  await btn('保留当前状态并结束导览')
  await expect(page.locator('[data-speaker]')).toHaveCount(2)
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
