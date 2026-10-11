<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  value: number
  target: number
  colour: string
  unit?: string
}>()

const percent = computed(() => Math.min(100, props.target ? (props.value / props.target) * 100 : 0))
</script>

<template>
  <div>
    <div class="mb-1 flex justify-between text-xs">
      <span class="text-muted">{{ label }}</span>
      <span class="tabular-nums">{{ Math.round(value) }} / {{ target }}{{ unit ?? 'g' }}</span>
    </div>
    <div class="h-2 overflow-hidden rounded-full bg-border">
      <div class="h-full rounded-full transition-[width]" :class="colour" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
