<script setup lang="ts">
/** 共享的整幅图容器。各任务自行决定投影、叠放、阅读顺序与断点，容器不分配固定格子。 */
defineProps<{ label: string }>()
</script>

<template>
  <section class="investigation-scene" :aria-label="label">
    <slot name="background" />
    <slot />
    <slot name="annotation" />
  </section>
</template>

<style scoped>
.investigation-scene {
  position: relative;
  isolation: isolate;
  min-width: 0;
}
</style>
