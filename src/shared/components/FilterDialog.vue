<script setup lang="ts">
import { computed, ref } from 'vue'
import DialogFrame from './DialogFrame.vue'
import { emptyFilters, members, useInvestigation } from '../store'
import { db } from '../data'
import { topicName } from '../labels'
const store = useInvestigation()
const dialog = ref<InstanceType<typeof DialogFrame>>()
const draft = ref(emptyFilters())
const places = db.places
  .filter((p) => db.visits.some((v) => v.place_id === p.place_id))
  .sort((a, b) => a.name.localeCompare(b.name))
function open() {
  draft.value = { ...store.state.filters, members: [...store.state.filters.members] }
  dialog.value?.open()
}
const invalid = computed(() => !!(draft.value.to && draft.value.from && draft.value.to < draft.value.from))
function apply() {
  if (invalid.value) return
  store.applyFilters(draft.value)
  dialog.value?.close()
}
defineExpose({ open })
</script>

<template>
  <DialogFrame title="筛选条件" ref="dialog">
    <form @submit.prevent="apply">
      <h3>委员 <small>不勾选时显示全部</small></h3>
      <div class="choices">
        <label v-for="name in members" :key="name"
          ><input v-model="draft.members" type="checkbox" :value="name" />{{ name }}</label
        >
      </div>
      <h3>会议记录</h3>
      <div class="form-pair">
        <label
          >议题<select aria-label="议题" v-model="draft.topic">
            <option value="">全部议题</option>
            <option v-for="r in db.topics" :key="r.topic_id" :value="r.topic_id">
              {{ topicName[r.topic_id] }}
            </option>
          </select></label
        >
        <label
          >场次<select aria-label="场次" v-model="draft.meeting">
            <option :value="0">全部会议</option>
            <option v-for="r in db.meetings" :key="r.meeting_id" :value="r.meeting_no">
              第 {{ r.meeting_no }} 场 {{ r.date }}
            </option>
          </select></label
        >
      </div>
      <h3>出行记录 <small>按行程开始日筛选，含首尾两日</small></h3>
      <div class="form-pair">
        <label>起始日期<input type="date" v-model="draft.from" min="2040-03-31" max="2040-08-02" /></label>
        <label>结束日期<input type="date" v-model="draft.to" min="2040-03-31" max="2040-08-02" /></label>
      </div>
      <p class="danger" v-if="invalid" role="alert">起始日期不能晚于结束日期。</p>
      <label class="field"
        >到访地点（记者版名称）<select v-model="draft.place">
          <option value="">全部地点，保留无可见到访的行程</option>
          <option v-for="p in places" :key="p.place_id" :value="p.place_id">
            {{ p.name }} · {{ p.place_id }}
          </option>
        </select></label
      >
      <p class="hint">会议条件不改变行程。日期和地点不改变会议分差。锁定的行程 ID 保留，结果取交集。</p>
      <div class="between form-end">
        <button class="quiet" type="button" @click="draft = emptyFilters()">清空选择</button
        ><button class="primary">应用筛选</button>
      </div>
    </form>
  </DialogFrame>
</template>
