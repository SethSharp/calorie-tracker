<script setup lang="ts">
import { Minus, Plus, Trash2 } from 'lucide-vue-next'
import { formatAmount } from '../lib/nutrition'

const STEP = 0.5

const servings = defineModel<number>({ required: true })

// Off-grid amounts (1.2 after a grams edit) snap to the next half in the direction pressed
const down = () => (servings.value = Math.max(0, (Math.ceil(servings.value / STEP) - 1) * STEP))
const up = () => (servings.value = (Math.floor(servings.value / STEP) + 1) * STEP)
</script>

<template>
  <div class="flex shrink-0 items-center rounded-full border border-border">
    <button type="button" class="p-2" :aria-label="servings <= STEP ? 'Remove' : 'Half a serving less'" @click="down">
      <Trash2 v-if="servings <= STEP" class="size-4 text-danger" />
      <Minus v-else class="size-4" />
    </button>
    <span class="min-w-8 text-center text-sm font-medium tabular-nums" aria-live="polite">{{ formatAmount(servings) }}</span>
    <button type="button" class="p-2" aria-label="Half a serving more" @click="up">
      <Plus class="size-4" />
    </button>
  </div>
</template>
