import { firstDay, lastDay, type Aligned, includesSource } from './alignment'
export const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
export const dateModes = { all: '全部日期', original: '排除修正年份', corrected: '只看修正年份' }
export type YearSet = keyof typeof dateModes
const dayMs = 86400000
export const calendar = Array.from({ length: Math.round((lastDay - firstDay) / dayMs) + 1 }, (_, index) => {
  const time = new Date(firstDay + index * dayMs)
  return { index, date: time.toISOString().slice(0, 10), weekday: time.getUTCDay() }
})
function tally(rows: Aligned[]) {
  const n = [0, 0, 0]
  for (const r of rows)
    includesSource(r.group).forEach((yes, k) => {
      if (yes) n[k]++
    })
  return n
}
export function weekly(rows: Aligned[], mode: YearSet) {
  const all = rows.filter((r) => r.date !== undefined)
  const keep = all.filter((x) => mode === 'all' || x.corrected === (mode === 'corrected'))
  const totals = tally(keep)
  const days = calendar.map((day) => {
    const hits = keep.filter((r) => r.date === day.date)
    const counts = tally(hits)
    return { ...day, counts, hits, lost: hits.filter((r) => r.group === '00').length }
  })
  const summary = weekdays.map((label, id) => {
    const matches = days.filter((d) => d.weekday === id)
    const hits = matches.flatMap((d) => d.hits)
    const counts = tally(hits)
    return {
      label,
      id,
      counts,
      shares: counts.map((n, k) => (totals[k] ? n / totals[k] : null)),
      hits,
      lost: hits.filter((r) => r.group === '00').length,
    }
  })
  const peak = [...days].sort((a, b) => b.hits.length - a.hits.length || a.index - b.index)[0]
  const leaders = summary.filter(
    (d) => d.hits.length > 0 && d.hits.length === Math.max(...summary.map((x) => x.hits.length)),
  )
  // 年份开关不改变扇区的标尺。相同类型的同一批数据可以直接对照。
  const freq = new Map<string, number>()
  all.forEach((r) => freq.set(r.date!, 1 + (freq.get(r.date!) ?? 0)))
  return {
    days,
    totals,
    summary,
    peak,
    leaders,
    limit: Math.max(1, ...freq.values()),
    corrected: all.filter((x) => x.corrected).length,
    all: all.length,
  }
}
const step = (2 * Math.PI) / 7
export function polar(idx: number, r: number) {
  const theta = (idx + calendar[0].weekday - 2) * step
  return [Math.sin(theta) * r, -Math.cos(theta) * r]
}
export function strand(idx: number, track: number, fraction: number) {
  if (!fraction) return ''
  const length = Math.min(1, fraction) * 0.91
  const n = Math.max(2, Math.ceil(22 * length))
  return Array.from({ length: n + 1 }, (_, j) => {
    const moment = idx - 0.455 + (length * j) / n
    const [x, y] = polar(moment, 62 + moment * 2.02 + track * 4.1)
    return (j ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
  }).join(' ')
}
