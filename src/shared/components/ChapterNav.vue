<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { List, X } from '@lucide/vue'
const emit = defineEmits<{ jump: [id: string]; atlas: [] }>()
const entries = [
  ['origin', '材料来源', '起点', '哪位委员同时被两方遗漏？'],
  ['scores-room', '行业分差', 'Q1', '两方各自的评分能支持指控吗？'],
  ['restore-room', '补回证据', 'Q3', '补到哪一步，分差改变方向？'],
  ['alignment-room', '事件对齐', 'Q3', '三份材料的同一条记录分别出现在哪里？'],
  ['rules-room', '口径检验', 'Q3', '哪种计权选择更容易让方向翻转？'],
  ['traces-room', '活动比较', 'Q2', '参会、行程和到访的排名相同吗？'],
  ['activities', '委员足迹', 'Q2', '在海图、会议和遗漏对照中核查。'],
  ['people-room', '个人画像', 'Q4', '同一个人在不同材料里有什么差别？'],
  ['sampling-room', '取样偏差', 'Q4', '按条数和按比例，谁的遗漏最大？'],
  ['voices-room', '理由网络', 'Q4', '哪些原话重复出现，谁持相反意见？'],
  ['rosters-room', '换人实验', 'Q5', '只替换一人，方向能否翻转？'],
  ['evidence-room', '原始证据', '核查', '回查关系 ID、原文与原始字段。'],
] as const
const main = [
  'origin',
  'scores-room',
  'restore-room',
  'alignment-room',
  'activities',
  'people-room',
  'rosters-room',
  'evidence-room',
]
const sections = entries.filter(([k]) => main.includes(k))
const current = ref<string>('origin')
const label = ref('材料来源')
const menu = ref<HTMLDialogElement>()
let frame = 0
function track() {
  frame = 0
  const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
  const part = end
    ? entries.at(-1)
    : [...entries].reverse().find(([id]) => {
        const scene = id === 'activities' ? null : document.getElementById(id)
        return (
          !!scene &&
          scene.getBoundingClientRect().top <= Math.min(330, Math.max(172, window.innerHeight * 0.33))
        )
      })
  if (part) {
    label.value = part[1]
    current.value =
      (
        {
          'traces-room': 'activities',
          'sampling-room': 'people-room',
          'voices-room': 'people-room',
          'rules-room': 'restore-room',
        } as Record<string, string>
      )[part[0]] ?? part[0]
  }
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(track)
}
function go(id: string) {
  menu.value?.close()
  if (id === 'activities') emit('atlas')
  else emit('jump', id)
}
onMounted(() => {
  schedule()
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
})
onUnmounted(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
})
</script>
<template>
  <nav aria-label="调查章节" class="chapters">
    <span class="location">{{ label }}</span>
    <button
      v-for="[id, name] of sections"
      class="shortcut"
      :data-shortcut="id"
      :key="id"
      :aria-current="id === current ? 'location' : undefined"
      @click="go(id)"
    >
      {{ name }}
    </button>
    <button @click="menu?.showModal()" class="browse" aria-label="全部调查章节"><List />目录</button>
  </nav>
  <dialog ref="menu" aria-label="全部调查章节" class="contents" @click.self="menu?.close()">
    <div>
      <header>
        <h2>调查目录</h2>
        <button aria-label="收起目录" @click="menu?.close()"><X /></button>
      </header>
      <button
        class="toc-line"
        v-for="[id, name, q, desc] of entries"
        :key="id"
        :data-chapter="id"
        @click="go(id)"
      >
        <small>{{ q }}</small
        ><b>{{ name }}</b
        ><span>{{ desc }}</span>
      </button>
    </div>
  </dialog>
</template>
<style scoped>
.book-line .chapters {
  gap: clamp(13px, 1.5vw, 29px);
  padding-block: 6px;
  overflow: visible;
}
.chapters button {
  padding: 7px 0;
}
.chapters .shortcut[aria-current] {
  color: var(--book-action);
  font-weight: 670;
  position: relative;
}
.chapters .shortcut[aria-current]:after {
  content: '';
  position: absolute;
  width: 5px;
  height: 5px;
  background: currentColor;
  bottom: -3px;
  left: calc(50% - 2.5px);
  border-radius: 50%;
}
.chapters .browse {
  color: var(--book-muted);
  display: inline-flex;
  gap: 4px;
}
.location {
  display: none;
  color: var(--book-action);
  font-weight: 600;
}
.contents {
  padding: 0;
  margin: auto;
  width: min(635px, 94%);
  max-height: 89svh;
  background: var(--book-bg);
  color: var(--book-ink);
  overflow: auto;
  border: none;
  border-radius: 2px;
  box-shadow: 0 20px 80px #15282a38;
}
.contents > div {
  padding: clamp(17px, 3.2vw, 42px);
}
.contents header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 22px;
}
.contents h2 {
  font: 620 clamp(24px, 2.5vw, 40px) var(--book-title);
}
.toc-line {
  display: grid;
  grid-template-columns: 50px 103px 1fr;
  width: 100%;
  padding: 10px 0;
  border-top: 1px solid var(--muteline);
  text-align: left;
}
.toc-line b {
  font-size: 15px;
}
.toc-line span {
  color: var(--book-muted);
  font-size: 13px;
}
.toc-line small,
.toc-line:hover b {
  color: var(--book-action);
}
@media (max-width: 1240px) {
  .book-line .chapters {
    gap: 12px;
  }
  .book-line .chapters button {
    font-size: 12px;
  }
}
@media (max-width: 1220px) {
  .book-line .chapters [data-shortcut='alignment-room'] {
    display: none;
  }
}
@media (max-width: 1090px) {
  .book-line .chapters [data-shortcut='scores-room'],
  .book-line .chapters [data-shortcut='rosters-room'] {
    display: none;
  }
}
@media (max-width: 970px) {
  .book-line .chapters .shortcut {
    display: none;
  }
  .location {
    display: inline-block;
    font-size: 13px;
  }
  .book-line .chapters {
    gap: 22px;
  }
}
@media (max-width: 790px) {
  .book-line .chapters {
    padding: 3px 0 7px;
    justify-content: center;
  }
  .book-line .chapters .shortcut {
    display: none;
  }
  .chapters button {
    padding: 4px 0;
  }
}
@media (max-width: 520px) {
  .toc-line {
    grid-template-columns: 31px 65px 1fr;
    gap: 7px;
  }
  .toc-line span {
    font-size: 11px;
  }
  .toc-line b {
    font-size: 13px;
  }
}
</style>
