<script setup lang="ts">
import { ref } from 'vue'
import { X } from '@lucide/vue'
defineProps<{ title: string }>()
const emit = defineEmits<{ closed: [] }>()
const panel = ref<HTMLDialogElement>()
function open() {
  panel.value?.showModal()
}
function close() {
  panel.value?.close()
}
defineExpose({ open, close })
</script>

<template>
  <dialog class="case-dialog" ref="panel" @close="emit('closed')" :aria-label="title" @click.self="close">
    <div class="modal">
      <div class="between">
        <h2>{{ title }}</h2>
        <button aria-label="关闭" class="icon" @click="close"><X /></button>
      </div>
      <slot />
    </div>
  </dialog>
</template>
