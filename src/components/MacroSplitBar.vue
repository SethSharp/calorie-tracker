<script setup lang="ts">
import { computed } from 'vue'
import type { Macros } from '../lib/db'
import { MACROS, round } from '../lib/nutrition'

const props = defineProps<{ macros: Macros }>()

// Share of the energy each macro supplies, which is what makes a food "a protein" or "a carb"
const segments = computed(() => {
  const energy = MACROS.map((macro) => ({ ...macro, kcal: props.macros[macro.key] * macro.kcalPerGram }))
  const total = energy.reduce((all, segment) => all + segment.kcal, 0)

  return energy.filter((segment) => segment.kcal > 0).map((segment) => ({ ...segment, percent: (segment.kcal / total) * 100 }))
})

const label = computed(() => segments.value.map((segment) => `${segment.label} ${round(segment.percent)}%`).join(', '))
</script>

<template>
  <div class="flex h-1.5 gap-0.5 overflow-hidden rounded-full" role="img" :aria-label="label || 'No macros'" :title="label">
    <div v-for="segment in segments" :key="segment.key" class="rounded-full" :class="segment.colour" :style="{ width: `${segment.percent}%` }" />
    <div v-if="!segments.length" class="w-full bg-border" />
  </div>
</template>
