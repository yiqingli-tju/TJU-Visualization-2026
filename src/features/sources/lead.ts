import type { View } from '../../shared/store'
import { getStances, getParticipants } from '../../shared/data'

/** Short case uses the same record IDs in every chapter. These are starting conditions,
 * not cached answers: all chart totals are recomputed from the current sample. */
const person = 'Simone Kat'
const topic = 'heritage_walking_tour'
const rows = getStances({ source: 'journalist', missingFrom: 'TROUT', members: [person] })
const part = rows.filter((r) => r.topic_id === topic)
const anchor = part.find((r) => r.meeting_no === 7 && r.item_kind === 'discussion')!
const group = getParticipants(anchor.item_id)
const cross = (partial = false): Partial<View> => ({
  source: 'TROUT',
  scoreView: 'members',
  alignmentKind: 'stance',
  profileBase: 'TROUT',
  missing: true,
  focus: person,
  recordId: partial ? anchor.stance_id : rows[0].stance_id,
  highlight: (partial ? part : rows).map((r) => ({ kind: 'stance', id: r.stance_id })),
})
export const leadCount = rows.length
export const featureStops = [
  {
    label: '比较',
    question: 'Q1',
    section: 'scores-room',
    hint: '旅游方少了谁？看 Simone 的两个均分，再点右侧补回。',
    patch: (): Partial<View> => ({ source: 'TROUT', scoreView: 'members', focus: person }),
  },
  {
    label: '瀑布',
    question: 'Q3',
    section: 'restore-room',
    hint: '看第 1 步是否跨零。上方读分差，下方读这一步的变化。',
    patch: (): Partial<View> => ({ ...cross(), restoreChart: 'waterfall' }),
  },
  {
    label: '换序',
    question: 'Q3',
    section: 'restore-room',
    hint: '换遍补回顺序。哪位委员始终在跨零的那一步？',
    patch: (): Partial<View> => ({ ...cross(), restoreChart: 'orders' }),
  },
  {
    label: '拆分',
    question: 'Q3',
    section: 'restore-room',
    hint: '对照暂不补和只补。试着拿掉徒步游这组记录。',
    patch: (): Partial<View> => ({
      ...cross(true),
      restoreChart: 'detail',
      fragmentBy: 'topic',
      fragmentTest: 'omit',
    }),
  },
  {
    label: '对齐',
    question: 'Q3',
    section: 'alignment-room',
    hint: '第 7 场，沿 Simone 的同一条参与关系竖着读三行。',
    patch: (): Partial<View> => ({
      ...cross(true),
      restoreChart: 'detail',
      fragmentBy: 'topic',
      fragmentTest: 'omit',
    }),
  },
  {
    label: '同项',
    question: 'Q4',
    section: 'voices-room',
    hint: '切换来源。谁用了相同的理由，却给出不同的评分？',
    patch: (): Partial<View> => ({
      source: 'TROUT',
      actorEdge: anchor.stance_id,
      highlight: group.map((r) => ({ kind: 'stance', id: r.stance_id })),
    }),
  },
  {
    label: '原话',
    question: 'Q4',
    section: 'evidence-room',
    hint: '最后核对姓名、原文和关系 ID。可保留此步或返回原调查。',
    patch: (): Partial<View> => ({
      ...cross(true),
      restoreChart: 'detail',
      fragmentBy: 'topic',
      fragmentTest: 'omit',
    }),
  },
]
