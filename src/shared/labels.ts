import type { Sector, Source } from './types'
import type { SelectableKind } from './data'
import type { ComparisonIssue, Direction } from './analytics'

export const sources: Source[] = ['TROUT', 'FILAH', 'union', 'journalist']
export const sourceName: Record<Source, string> = {
  TROUT: '旅游方',
  FILAH: '渔业方',
  union: '双方并集',
  journalist: '记者版',
}
export const sectorName: Record<Sector, string> = {
  tourism: '旅游',
  fishing: '渔业',
  mixed: '混合',
  unlabelled: '未标注',
}
export const topicName: Record<string, string> = {
  affordable_housing: '可负担住房',
  expanding_tourist_wharf: '扩建旅游码头',
  statue_john_smoth: '约翰纪念像',
  deep_fishing_dock: '渔港深度维护',
  new_crane_lomark: '洛马克新起重机',
  fish_vacuum: '鱼类输送泵',
  low_volume_crane: '小型卸货起重机',
  renaming_park_himark: '公园更名',
  name_harbor_area: '港区命名',
  name_inspection_office: '检查站命名',
  marine_life_deck: '海洋生物观景台',
  seafood_festival: '海鲜节',
  heritage_walking_tour: '历史街区徒步游',
  waterfront_market: '滨水市场',
  concert: '音乐会',
}
export const kindName: Record<SelectableKind, string> = {
  member: '委员',
  organization: '组织',
  meeting: '会议',
  topic: '议题',
  item: '讨论或计划',
  stance: '表态',
  place: '地点',
  trip: '行程',
  visit: '到访',
}
export const comparisonNotice: Record<ComparisonIssue, string> = {
  empty: '两个行业均无有效评分，分差不可比。',
  'no-tourism': '缺少旅游业有效评分，分差不可比。',
  'no-fishing': '缺少渔业有效评分，分差不可比。',
  unpaired: '没有委员同时具备两行业的有效评分，无法按委员等权计算分差。',
}
export const directionName: Record<Direction, string> = {
  none: '全部口径均不可比',
  equal: '所有可比口径下两行业相等',
  tourism: '方向稳定：旅游较高',
  fishing: '方向稳定：渔业较高',
  'tourism-or-equal': '旅游较高或相等，未出现渔业较高',
  'fishing-or-equal': '渔业较高或相等，未出现旅游较高',
  mixed: '方向随口径改变',
}
export const roleName: Record<string, string> = {
  'Committee Chair': '主席',
  'Vice Chair': '副主席',
  Treasurer: '财务主管',
  Member: '委员',
}
export const zoneName: Record<string, string> = {
  government: '政府区域',
  connector: '交通节点',
  commercial: '商业区',
  residential: '住宅区',
  industrial: '工业区',
  tourism: '旅游区',
}
export function signed(x: number | null, digits = 3) {
  if (x === null) return '不可比'
  return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(digits)
}
export function shortName(name: string) {
  return name.split(' ')[0]
}
