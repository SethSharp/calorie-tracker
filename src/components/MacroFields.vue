<script setup lang="ts">
import type { Macros } from '../lib/db'

const macros = defineModel<Macros>({ required: true })

const fields = [
  { key: 'kcal', label: 'Calories (kcal)' },
  { key: 'protein', label: 'Protein (g)' },
  { key: 'carbs', label: 'Carbs (g)' },
  { key: 'fat', label: 'Fat (g)' },
] as const
</script>

<template>
  <div class="grid grid-cols-2 gap-3">
    <label v-for="field in fields" :key="field.key" class="grid min-w-0 gap-1 text-sm">
      <span class="text-muted">{{ field.label }}</span>
      <input v-model.number="macros[field.key]" type="number" step="any" inputmode="decimal" min="0" />
    </label>
  </div>
</template>
