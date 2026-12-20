import { score, type ScoreOptions } from '../../shared/analytics'
import { topicName } from '../../shared/labels'
import type { Stance } from '../../shared/types'
import { currentStep, moved, type Series } from './orders'
export type Division = 'topic' | 'meeting' | 'record'
export type Experiment = 'omit' | 'only'

export function groupKey(r: Stance, by: Division) {
  return by === 'topic' ? r.topic_id : by === 'meeting' ? String(r.meeting_no) : r.stance_id
}
export function fragmentStudy(series: Series, options: ScoreOptions, person: string, by: Division) {
  const path = currentStep(series, person)
  if (!path) return
  const { prior, step, rows, number } = path
  const groups = new Map<string, Stance[]>()
  const sorted = [...step.added].sort(
    (a, b) => a.meeting_no - b.meeting_no || a.stance_id.localeCompare(b.stance_id),
  )
  for (const r of sorted) {
    const key = groupKey(r, by)
    const bucket = groups.get(key) ?? []
    bucket.push(r)
    groups.set(key, bucket)
  }
  // 留组与删组都固定上一步的全部记录。结果按关系 ID 拼接，单条跨行业也只删除一次。
  const included = new Set(rows.map((r) => r.stance_id))
  const entries = Array.from(groups, ([key, records]) => {
    const exclude = new Set(records.map((r) => r.stance_id))
    const minus = score(
      step.rows.filter((r) => !exclude.has(r.stance_id)),
      options,
    )
    const plus = score([...prior.rows, ...records], options)
    const label =
      by === 'topic'
        ? topicName[key]
        : by === 'meeting'
          ? '第 ' + key + ' 场'
          : '第 ' +
            records[0].meeting_no +
            ' 场 · ' +
            topicName[records[0].topic_id] +
            (records[0].item_kind === 'plan' ? ' / 计划' : ' / 讨论')
    return {
      key,
      label,
      records,
      count: records.filter((r) => included.has(r.stance_id)).length,
      minus,
      plus,
      omit: moved(step.result, minus),
      only: moved(prior.result, plus),
    }
  })
  return { person, prior, step, number, entries, by }
}
export type Fragments = NonNullable<ReturnType<typeof fragmentStudy>>
export type Fragment = Fragments['entries'][number]
export function sortedFragments(study: Fragments, mode: Experiment) {
  const value = (a: Fragment) => (a[mode].shift === null ? -1 : Math.abs(a[mode].shift!))
  return [...study.entries].sort((a, b) => value(b) - value(a))
}
