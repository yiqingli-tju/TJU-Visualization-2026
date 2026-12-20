import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

const snapshots = [
  '01-coverage',
  '02-restore',
  '03-reorder',
  '04-meeting',
  '05-teddy',
  '06-simone',
  '07-phrase',
  '08-debate',
  '09-swap',
  '10-merged',
  '11-paired',
  '12-members',
  '13-waterfall',
  '14-orders',
  '15-omit',
  '16-only',
  '17-event',
  '18-organization',
  '19-week',
  '20-original',
  '21-day',
]
for (const key of snapshots) {
  test('从离线成品重新导入 ' + key, async ({ page }) => {
    const file = resolve('docs/investigations/snapshots/' + key + '.json')
    const record = JSON.parse(readFileSync(file, 'utf8')).steps.at(-1).state
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    await page.goto(pathToFileURL(resolve('dist/index.html')).href)
    await page.getByRole('button', { name: '保存快照', exact: true }).click()
    await page.locator('dialog[open] input[type=file]').setInputFiles(file)
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(page.locator('[data-source="' + record.source + '"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    if (record.focus)
      await expect(page.locator('[data-member="' + record.focus + '"]')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    if (record.recordId)
      await expect(page.locator('[data-record][aria-pressed=true]')).toHaveAttribute(
        'data-record',
        record.recordId,
      )
    switch (key) {
      case '12-members':
        await expect(page.locator('[data-rating]')).toHaveCount(105)
        break
      case '13-waterfall':
        await expect(page.locator('[data-shift="Simone Kat"]')).toHaveText('+0.717')
        break
      case '14-orders':
        await expect(page.locator('[data-order] .flip')).toHaveCount(6)
        break
      case '15-omit':
      case '16-only':
        await expect(page.locator('[data-result]')).toContainText(key === '15-omit' ? '−0.061' : '−0.241')
        await expect(page.locator('[data-fragment-record]')).toHaveCount(11)
        break
      case '17-event':
        await expect(page.locator('[data-event-copy]')).toContainText('历史街区徒步游')
        await expect(page.locator('[data-event-id][aria-pressed=true]')).toHaveAttribute(
          'data-event-id',
          record.recordId,
        )
        break
      case '18-organization':
        await expect(page.locator('[data-actor-coverage]')).toContainText('1 / 3')
        await expect(page.locator('[data-actor-match]')).toContainText('评分不同')
        break
      case '19-week':
      case '20-original':
        await expect(page.locator('[data-week-fraction]')).toHaveText(key === '19-week' ? '40.5%' : '13.9%')
        await expect(page.locator('[data-week-day]')).toContainText('2040-07-17')
        break
      case '21-day':
        await expect(page.getByTestId('selection-chip')).toContainText('44 个对象')
        await expect(page.locator('[data-event-copy]')).toContainText('07-17')
        break
      case '01-coverage':
        await expect(page.locator('.record-controls')).toContainText('22 条')
        break
      case '02-restore':
        await expect(page.locator('.record-controls')).toContainText('45 条')
        await expect(page.locator('[data-addition]').first()).toContainText('+0.139')
        break
      case '03-reorder':
        await expect(page.locator('[data-addition]').first()).toContainText('−0.366')
        break
      case '04-meeting':
        await expect(page.locator('[data-score=journalist]')).toContainText('−0.029')
        break
      case '05-teddy':
        await expect(page.locator('.stops details[open]')).toContainText('trip_3|2519420987|0')
        break
      case '06-simone':
        await expect(page.getByTestId('selection-chip')).toContainText('204 个对象')
        break
      case '07-phrase':
        await expect(page.locator('[data-verbatim]')).toHaveCount(34)
        break
      case '08-debate':
        await expect(page.locator('[data-speaker]')).toHaveCount(2)
        break
      case '09-swap':
        await expect(page.getByTestId('simulation')).toContainText('+0.490')
        break
      case '10-merged':
        await expect(page.getByTestId('simulation')).toContainText('+0.360')
        break
      case '11-paired':
        await expect(page.getByTestId('simulation')).toContainText('−1.350')
        await expect(page.getByTestId('simulation')).toContainText('模拟名单实际计入 1 / 3 人')
        break
    }
    expect(errors).toEqual([])
  })
}
