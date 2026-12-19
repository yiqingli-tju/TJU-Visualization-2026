<script setup lang="ts">
import { computed } from 'vue'
import { Lock, LockOpen, Users, Focus } from '@lucide/vue'
import { baseRoster, useInvestigation } from '../../shared/store'
import { roleName, sourceName } from '../../shared/labels'
import { getEvidence } from '../../shared/data'
const store = useInvestigation()
const metrics = [
  ['stances', '参与', '会议参与关系数，按委员与讨论、计划之间的边计数'],
  ['meetings', '场次', '有委员参与记录的不同场次，合计按场次去重'],
  ['trips', '行程', '当前可见的行程数，包括没有可见地点的行程'],
  ['visits', '到访', '按来源过滤后的到访关系数'],
] as const
const timeMetrics = [
  ['discussions', '讨论', '讨论参与记录数'],
  ['plans', '计划', '计划参与记录数'],
  ['coveredMinutes', '推断', '记录开始到推断结束，按人合并后的分钟数'],
  ['observedMinutes', '观测', '首末可见到访按人合并后的分钟数'],
] as const
const timeAvailable = computed(() => store.summary.coveredMinutes !== null)
const timeMode = computed(() => timeAvailable.value && store.state.activityMode === 'time')
const columns = computed(() => (timeMode.value ? timeMetrics : metrics))
const max = computed(() => Math.max(1, ...store.profiles.map((m) => m.stances)))
const marker = (name: string) => {
  const roster = store.state.roster
  if (!roster) return ''
  if (roster.includes(name)) return baseRoster.includes(name) ? '留' : '入'
  return baseRoster.includes(name) ? '出' : ''
}
</script>
<template>
  <section class="panel activities" aria-labelledby="activities-heading">
    <div class="panel-head">
      <h2 id="activities-heading">
        <Users />委员活动<span class="label">{{ sourceName[store.state.source] }}</span>
      </h2>
      <div class="row">
        <div v-if="timeAvailable" class="seg">
          <button :aria-pressed="!timeMode" @click="store.change('显示活动计数', { activityMode: 'counts' })">
            计数
          </button>
          <button
            :aria-pressed="timeMode"
            @click="store.change('查看行程覆盖时间', { activityMode: 'time' })"
          >
            时间
          </button>
        </div>
        <button
          class="lock"
          :class="{ accent: store.state.lock }"
          :disabled="!store.state.lock && !store.summary.trips"
          @click="store.toggleLock()"
        >
          <Lock v-if="store.state.lock" /><LockOpen v-else />{{ store.state.lock ? '解除锁定' : '锁定行程' }}
        </button>
      </div>
    </div>
    <div class="activity-grid column-labels" :class="{ time: timeMode }">
      <span>委员</span><span v-for="m in columns" :key="m[0]" :title="m[2]">{{ m[1] }}</span>
    </div>
    <button
      v-for="p in store.profiles"
      :key="p.name"
      :data-member="p.name"
      class="activity-grid person"
      :class="{ time: timeMode }"
      :aria-pressed="store.state.focus === p.name"
      :data-mark="store.marked('member', p.name) ?? undefined"
      :data-hover="store.isHovered('member', p.name) || undefined"
      @mouseenter="store.hover({ kind: 'member', id: p.name })"
      @mouseleave="store.hover(null)"
      @click="store.focus(store.state.focus === p.name ? null : p.name)"
    >
      <span class="person-name">
        <Focus v-if="store.state.focus === p.name" />{{ p.name }}
        <em v-if="marker(p.name)" class="roster-mark">{{ marker(p.name) }}</em>
        <small v-else-if="getEvidence('member', p.name)?.role !== 'Member'">{{
          roleName[getEvidence('member', p.name)!.role]
        }}</small>
      </span>
      <template v-for="m in columns" :key="m[0]">
        <span v-if="m[0] === 'stances'" class="activity-bar"
          ><i><b :style="{ width: (100 * p.stances) / max + '%' }"></b></i>{{ p.stances }}</span
        >
        <span v-else>{{ p[m[0]] }}</span>
      </template>
    </button>
    <div class="activity-grid totals" :class="{ time: timeMode }" data-testid="totals">
      <span>{{ timeMode ? '合计' : '合计（场次去重）' }}</span
      ><span v-for="m in columns" :key="m[0]">{{ store.summary[m[0]] }}</span>
    </div>
    <div v-if="timeMode" class="activity-info">
      讨论与计划按参与记录计数。推断区间、首末观测跨度分别按人去重，单位为分钟。
    </div>
    <div v-else class="between activity-info">
      <span>无可见到访的行程 {{ store.summary.trips - store.summary.tripsWithVisits }} 次</span>
      <span v-if="store.state.lock"
        >可见 {{ store.summary.trips }} / 锁定 {{ store.state.lock.ids.length }} 次</span
      >
      <span v-else>点击委员查看明细</span>
    </div>
  </section>
</template>
