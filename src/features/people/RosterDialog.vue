<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight } from '@lucide/vue'
import SwapPreview from '../soundings/SwapPreview.vue'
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
const shown = ref(false)
const out = ref('Teddy Goldstein')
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
function trySimone() {
  out.value = 'Teddy Goldstein'
  draft.value = ['Seal','Ed Helpsford','Simone Kat']
}
function open() {
  draft.value = [...(store.state.roster ?? baseRoster)]
  out.value =
    baseRoster.find((n) => !draft.value.includes(n)) ??
    baseRoster.find((n) => n === store.state.focus) ??
    'Teddy Goldstein'
  shown.value = true
  dialog.value?.open()
}
function apply() {
  store.setRoster(draft.value)
  dialog.value?.close()
}
defineExpose({ open })
</script>
<template>
  <DialogFrame ref="dialog" title="模拟换人" class="roster-sheet" @closed="shown = false">
    <div class="swap-options">
      <p class="hint">
        固定记者版的会议记录，对比两份三人名单。模拟沿用议题、场次和计权条件，独立于真实来源和委员筛选。
      </p>
      <button class="plain" @click="goAll">进入实验，查看全部 20 份名单 ↗</button>
      <SwapPreview v-if="shown" v-model:out="out" :draft="draft" @pick="draft = $event" />
      <small
        >旅游方原名单为
        {{ baseRoster.map(shortName).join('、') }}。选择换出者后，点图上的名字或圆点换入。</small
      >
    </div>
    <div class="swap-roster">
      <div class="between">
        <h3>
          模拟名单 <small>{{ draft.length }}/3</small>
        </h3>
        <button
          class="plain"
          @click="trySimone"
        >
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
    </div>
    <div class="swap-audit">
      <div v-for="s in breakdown" :key="s.id" class="participation" :data-testid="s.id">
        <p>
          <b>{{ s.label }}</b
          >实际计入 <b>{{ s.count }} / {{ s.people.length }}</b> 人， 旅游
          {{ s.result.tourism.count }} 条、渔业 {{ s.result.fishing.count }} 条{{
            store.state.memberEqual ? '（按委员等权）' : ''
          }}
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
    </div>
    <div class="between form-end">
      <button class="quiet" @click="draft = [...baseRoster]">恢复原名单</button>
      <button class="primary" :disabled="draft.length !== 3" @click="apply">应用模拟</button>
    </div>
  </DialogFrame>
</template>

<style>
dialog.case-dialog.roster-sheet {
  width: min(1000px, 95%);
  max-height: 94svh;
}
.roster-sheet .modal {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  column-gap: clamp(26px, 4vw, 60px);
}
.roster-sheet .modal > .between,
.roster-sheet .swap-audit {
  grid-column: 1/-1;
}
.roster-sheet .swap-audit {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 5%;
  margin-top: 13px;
}
.roster-sheet .swap-audit .participation {
  border: none;
}
.roster-sheet .swap-audit .participation li {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  justify-content: space-between;
  font-size: 12px;
}
.roster-sheet .modal .simulation-result b {
  font-size: clamp(22px, 2.2vw, 32px);
}
.roster-sheet .modal .simulation-result {
  margin-top: 8px;
}
.roster-sheet .modal .form-end {
  position: sticky;
  bottom: 0;
  padding: 10px 0;
  background: var(--surface);
  margin-top: 12px;
}
.roster-sheet .swap-options .plain {
  margin-top: 6px;
}
@media (max-width: 790px) {
  dialog.case-dialog.roster-sheet {
    width: min(94%, 610px);
  }
  .roster-sheet .modal,
  .roster-sheet .swap-audit {
    display: block;
  }
  .roster-sheet .swap-audit .participation {
    margin-top: 16px;
  }
}
</style>
