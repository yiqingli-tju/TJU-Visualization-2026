<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight } from '@lucide/vue'
import DialogFrame from '../../shared/components/DialogFrame.vue'
import { members, baseRoster, useInvestigation } from '../../shared/store'
import { rosterSummary, simulate } from '../../shared/analytics'
import { comparisonNotice, shortName, signed } from '../../shared/labels'

const emit = defineEmits<{ openAll: [] }>()
function goAll() {
  dialog.value?.close()
  emit('openAll')
}
const store = useInvestigation()
const dialog = ref<InstanceType<typeof DialogFrame>>()
const draft = ref<string[]>([])
const before = computed(() => simulate(baseRoster, store.options, store.query))
const after = computed(() =>
  draft.value.length === 3 ? simulate(draft.value, store.options, store.query) : null,
)
const breakdown = computed(() => {
  const equal = store.state.memberEqual
  const samples = [{ label: '原名单', id: 'participation-before', result: before.value, roster: baseRoster }]
  if (after.value) {
    samples.push({ label: '模拟名单', id: 'participation', result: after.value, roster: draft.value })
  }
  return samples.map((s) => ({ ...s, ...rosterSummary(s.result, s.roster, equal) }))
})
function open() {
  draft.value = [...(store.state.roster ?? baseRoster)]
  dialog.value?.open()
}
function apply() {
  store.setRoster(draft.value)
  dialog.value?.close()
}
defineExpose({ open })
</script>
<template>
  <DialogFrame ref="dialog" title="模拟换人">
    <p class="hint">
      固定记者版的会议记录，对比两份三人名单。模拟沿用议题、场次和计权条件，独立于真实来源和委员筛选。
    </p>
    <button class="plain" @click="goAll">进入实验，查看全部 20 份名单 ↗</button>
    <h3>旅游方原名单</h3>
    <p>{{ baseRoster.join('、') }}</p>
    <div class="between">
      <h3>
        模拟名单 <small>{{ draft.length }}/3</small>
      </h3>
      <button class="plain" @click="draft = ['Seal', 'Ed Helpsford', 'Simone Kat']">
        试试 Teddy <ArrowRight /> Simone
      </button>
    </div>
    <div class="choices">
      <label v-for="m in members" :key="m"
        ><input
          type="checkbox"
          v-model="draft"
          :value="m"
          :disabled="draft.length === 3 && !draft.includes(m)"
        />{{ m }}</label
      >
    </div>
    <div class="simulation-result">
      <span
        >原名单 <b>{{ signed(before.gap) }}</b></span
      ><ArrowRight />
      <span
        >{{ draft.length ? draft.map(shortName).join('、') : '未选人' }}
        <b>{{ after ? signed(after.gap) : '请选择三人' }}</b></span
      >
    </div>
    <div v-for="s in breakdown" :key="s.id" class="participation" :data-testid="s.id">
      <p>
        <b>{{ s.label }}</b
        >实际计入 <b>{{ s.count }} / {{ s.people.length }}</b> 人， 旅游 {{ s.result.tourism.count }} 条、渔业
        {{ s.result.fishing.count }} 条{{ store.state.memberEqual ? '（按委员等权）' : '' }}
      </p>
      <p v-if="s.issue" class="sim-excluded">{{ comparisonNotice[s.issue] }}</p>
      <ul>
        <li v-for="p in s.people" :key="p.name" :class="{ out: !p.included }">
          <span>{{ p.name }}</span
          ><span>旅游 {{ p.tourism }} · 渔业 {{ p.fishing }}</span
          ><small>{{ p.note ?? '两行业均计入' }}</small>
        </li>
      </ul>
    </div>
    <p v-if="store.state.memberEqual" class="hint">
      每人行显示配对前的记录数。划线的委员缺少一侧或两侧评分，已从两行业均值中排除。
    </p>
    <div class="between form-end">
      <button class="quiet" @click="draft = [...baseRoster]">恢复原名单</button>
      <button class="primary" :disabled="draft.length !== 3" @click="apply">应用模拟</button>
    </div>
  </DialogFrame>
</template>
