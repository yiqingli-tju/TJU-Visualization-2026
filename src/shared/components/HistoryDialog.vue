<script setup lang="ts">
import { ref } from 'vue'
import { Download, Upload, Trash2, History, Save, ArrowUpRight } from '@lucide/vue'
import DialogFrame from './DialogFrame.vue'
import { maxSnapshotBytes, packSnapshot, useInvestigation, type Snapshot } from '../store'
import { sourceName } from '../labels'

const store = useInvestigation()
const dialog = ref<InstanceType<typeof DialogFrame>>()
const tab = ref<'history' | 'saved'>('saved')
const name = ref('')
const message = ref('')
const confirmDelete = ref<number>()
function open(save: boolean) {
  name.value = [
    sourceName[store.state.source],
    store.state.focus,
    store.simulation && '模拟换人',
    new Date().toLocaleTimeString('zh-CN'),
  ]
    .filter(Boolean)
    .join(' · ')
  tab.value = save ? 'saved' : 'history'
  confirmDelete.value = undefined
  message.value = ''
  dialog.value?.open()
}
function save() {
  if (!name.value.trim()) return
  const ok = store.save(name.value.trim())
  message.value = ok ? '快照已保存在当前浏览器。' : '浏览器未允许持久保存。请在关闭前导出。'
  name.value = ''
  confirmDelete.value = undefined
}
function download(s: Snapshot) {
  const file = new Blob([JSON.stringify(packSnapshot(s))], { type: 'application/json' })
  if (file.size > maxSnapshotBytes) {
    message.value = '快照超过 2 MB，无法在工作台重新导入。请缩小高亮范围后另存。'
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'oceanus-' + s.createdAt + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  input.value = ''
  try {
    if (file.size > maxSnapshotBytes) throw Error()
    store.restore(JSON.parse(await file.text()))
    dialog.value?.close()
  } catch {
    message.value = '无法导入，请选择本工作台导出的快照 JSON（不超过 2 MB）。'
  }
}
function remove(i: number) {
  if (confirmDelete.value !== i) {
    confirmDelete.value = i
    return
  }
  const persisted = store.forget(i)
  message.value = persisted ? '已删除快照。' : '本次已移除，浏览器未保存变更。'
  confirmDelete.value = undefined
}
function rewind(i: number) {
  store.rewind(store.steps.length - i - 1)
  dialog.value?.close()
}
function restore(s: Snapshot) {
  store.restore(s)
  dialog.value?.close()
}
defineExpose({ open })
</script>

<template>
  <DialogFrame title="操作记录与快照" ref="dialog">
    <div class="seg">
      <button :aria-pressed="tab === 'history'" @click="tab = 'history'"><History />操作记录</button>
      <button :aria-pressed="tab === 'saved'" @click="tab = 'saved'">
        <Save />快照 {{ store.saved.length }}
      </button>
    </div>
    <template v-if="tab === 'history'">
      <p class="hint">最近 100 步。回到某一步将移除后续步骤，可先保存快照。</p>
      <button
        v-for="(r, i) in [...store.steps].reverse()"
        :key="i"
        class="history-step"
        :disabled="i === 0"
        @click="rewind(i)"
      >
        <span class="history-number">{{ store.steps.length - i }}</span
        >{{ r.label }}
        <small>{{ i === 0 ? '当前' : '回到此步' }}</small>
      </button>
    </template>
    <template v-else>
      <form class="row save-row" @submit.prevent="save">
        <input v-model="name" type="text" aria-label="快照名称" maxlength="60" placeholder="输入快照名称" />
        <button class="primary" :disabled="!name.trim()">保存当前状态</button>
      </form>
      <div class="between">
        <small>本机保留最近 12 份，可导出跨设备复现。</small>
        <label class="file-btn"
          ><Upload />导入快照<input type="file" accept=".json" @change="upload"
        /></label>
      </div>
      <p role="status" class="notice" v-if="message">{{ message }}</p>
      <div class="empty" v-if="!store.saved.length">还没有保存的快照</div>
      <div class="saved" v-for="(s, i) in store.saved" :key="s.createdAt">
        <div>
          <strong>{{ s.name }}</strong
          ><small>{{ new Date(s.createdAt).toLocaleString('zh-CN') }} · {{ s.steps.length }} 步</small>
        </div>
        <button class="plain" @click="restore(s)">
          恢复<ArrowUpRight />
        </button>
        <button class="icon" aria-label="导出快照" title="导出快照" @click="download(s)"><Download /></button>
        <button class="icon" aria-label="删除快照" title="删除快照" @click="remove(i)">
          <span v-if="confirmDelete === i" class="danger">确认删除</span><Trash2 v-else />
        </button>
      </div>
    </template>
  </DialogFrame>
</template>
