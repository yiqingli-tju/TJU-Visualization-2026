/** 清洗表契约。来源布尔值只描述当前节点或关系，不能传递给相邻的记录。 */
export type Source = 'TROUT' | 'FILAH' | 'union' | 'journalist'
export interface SourceFlags {
  in_TROUT: boolean
  in_FILAH: boolean
}

/** 省略数组表示不限制，空数组表示无匹配。会议筛选与行程日期筛选分别生效。 */
export interface Query {
  source: Source
  /** 补证模式下排除此来源已有的表态、行程，行程下的到访跟随所属行程。 */
  missingFrom?: Source
  members?: readonly string[]
  topics?: readonly string[]
  meetings?: readonly number[]
  tripIds?: readonly string[]
  places?: readonly string[]
  /** 含首尾，按清洗后的行程开始日期 YYYY-MM-DD。 */
  dateRange?: readonly [string, string]
}

export interface Member extends SourceFlags {
  person_id: string
  role: string
}

export interface Organization extends SourceFlags {
  org_id: string
  type_inferred: boolean
}

export interface Meeting extends SourceFlags {
  meeting_id: string
  meeting_no: number
  label: string
  date_raw: string
  date: string | null
}

export interface Topic extends SourceFlags {
  topic_id: string
  title: string
  // 以下计数包含记者版所有参与者。分析委员时必须从可见 stances 重算。
  stances_tourism: number
  stances_fishing: number
  stances_mixed: number
  stances_unlabelled: number
}

export interface Item extends SourceFlags {
  item_id: string
  kind: 'discussion' | 'plan'
  meeting_no: number | null
  topic_id: string | null
  plan_type: string | null
  plan_type_raw: string | null
  title: string
  stub: boolean
}

export interface ItemLink extends SourceFlags {
  discussion_id: string
  plan_id: string
  status: string
  status_raw: string
  plan_is_stub: boolean
}

export interface ItemPlace extends SourceFlags {
  item_id: string
  place_id: string
  relation: 'travel' | 'refers_to'
  place_known: boolean
}

export type Sector = 'tourism' | 'fishing' | 'mixed' | 'unlabelled'
export interface Stance extends SourceFlags {
  stance_id: string
  item_id: string
  item_kind: Item['kind']
  meeting_no: number
  topic_id: string
  participant: string
  participant_type: 'member' | 'organization' | 'other_person'
  sentiment: number | null
  reason: string | null
  industry: string
  industry_raw_null: boolean
  sector: Sector
  topic_affordable_housing: boolean
  topic_seafood_festival: boolean
}

export interface Place extends SourceFlags {
  place_id: string
  name: string
  name_source: 'generated' | 'name' | 'label'
  zone: string | null
  zone_detail: string | null
  lon: number | null
  lat: number | null
  lat_raw: number | null
  lon_raw: number | null
  island: string | null
  nearest_city: string | null
  nearest_city_km: number | null
  type_inferred: boolean
  coords_missing: boolean
}

export interface Trip extends SourceFlags {
  trip_id: string
  person_id: string
  date: string
  date_raw: string
  weekday: string
  start: string
  start_raw: string
  end_raw: string
  // 推断结束时间、重叠、跨度及 n_visits 均以记者版为基准。
  end: string
  end_inferred: string
  end_rule: string
  duration_min: number
  observed_span_min: number
  n_visits: number
  n_visits_TROUT: number | null
  n_visits_FILAH: number | null
  year_fixed: boolean
  overnight: boolean
  zero_length: boolean
  overlaps: boolean
}

export interface Visit extends SourceFlags {
  visit_id: string
  trip_id: string
  person_id: string
  place_id: string
  zone: string | null
  time: string
  time_raw: string
  year_fixed: boolean
  outside_trip: boolean
  seq: number
  time_group_id: string
  time_group_first: boolean
  minutes_to_next: number | null
  tied_time: boolean
}

export interface Database {
  members: Member[]
  organizations: Organization[]
  meetings: Meeting[]
  topics: Topic[]
  items: Item[]
  item_links: ItemLink[]
  item_places: ItemPlace[]
  stances: Stance[]
  places: Place[]
  trips: Trip[]
  visits: Visit[]
}

/** Oceanus 地图底图，由清洗脚本从原包 oceanus_map.geojson 整理。坐标为 [经度, 纬度]。 */
export interface BasemapFeature {
  type: 'Feature'
  properties: {
    name: string
    /** 原包 Kind：Island、Fishing Ground、Ecological Preserve、city、buoy。 */
    kind: string
    /** 原包 Activities，拼写原样保留。 */
    activities: string[]
    description: string | null
  }
  geometry: { type: 'Polygon'; coordinates: [number, number][][] } | { type: 'Point'; coordinates: [number, number] }
}
export interface Basemap {
  type: 'FeatureCollection'
  /** [西, 南, 东, 北] */
  bbox: [number, number, number, number]
  features: BasemapFeature[]
}
