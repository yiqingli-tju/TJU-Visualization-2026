<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight } from '@lucide/vue'
import DialogFrame from '../../shared/components/DialogFrame.vue'
import { members, baseRoster, useInvestigation } from '../../shared/store'
import { simulate } from '../../shared/analytics'
import { shortName, signed } from '../../shared/labels'

const store = useInvestigation()
const dialog = ref<InstanceType<typeof DialogFrame>>()
const draft = ref<string[]>([])
const before = computed(() => simulate(baseRoster, store.options, store.query))
const after = computed(() =>
  draft.value.length === 3 ? simulate(draft.value, store.options, store.query) : null,
)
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
    <div class="between form-end">
      <button class="quiet" @click="draft = [...baseRoster]">恢复原名单</button>
      <button class="primary" :disabled="draft.length !== 3" @click="apply">
        应用模拟
      </button>
    </div>
  </DialogFrame>
</template>
