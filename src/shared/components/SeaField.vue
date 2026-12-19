<script setup lang="ts">
defineProps<{ night: boolean }>()
// 页边的曲线只作纸面纹理，刻意与地理图层分离。
const waves = Array.from({ length: 44 }, (_, n) => {
  const t = n / 43
  return (
    'M -100 ' +
    (490 + t * 240) +
    ' C 340 ' +
    (830 - t * 122) +
    ' 350 ' +
    (428 + t * 290) +
    ' 680 ' +
    (553 + t * 16) +
    ' S 1140 ' +
    (692 - t * 210) +
    ' 1320 ' +
    (448 + t * 156) +
    ' Q1430 ' +
    (278 + t * 366) +
    ' 1740 ' +
    (325 + t * 156)
  )
})
</script>
<template>
  <svg
    viewBox="0 0 1600 970"
    preserveAspectRatio="none"
    class="sea-field"
    :class="{ night }"
    aria-hidden="true"
    fill="none"
  >
    <g stroke="currentColor" stroke-width=".7">
      <path v-for="(d, i) in waves" :key="d" :d="d" :opacity="0.06 + Math.sin((i / 43) * Math.PI) * 0.18" />
    </g>
  </svg>
</template>
<style scoped>
.sea-field {
  position: absolute;
  pointer-events: none;
  top: 0;
  left: 0;
  width: 100%;
  height: 100svh;
  z-index: -1;
  color: #7f8571;
  opacity: 0.59;
  mask-image: linear-gradient(110deg, #000 0%, #0002 23%, #0009 43%, #0001 77%, #000);
}
.sea-field.night {
  color: #4baac2;
  opacity: 0.52;
  transform: translateY(-8%);
}
</style>
