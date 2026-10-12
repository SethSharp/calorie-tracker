<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Food, Meal } from '../lib/db'
import { portionMacros, portions, type Portion } from '../lib/meals'
import { round, scale } from '../lib/nutrition'

const props = defineProps<{ meal: Meal; foods: Map<string, Food> }>()

const emit = defineEmits<{
  add: [portions: Portion[]]
  cancel: []
}>()

// Today's amounts, tweakable without touching the saved meal. Clearing an item's grams skips it
const rows = ref(portions(props.meal, props.foods))
const chosen = computed(() => rows.value.filter((row) => row.grams > 0))
const preview = computed(() => portionMacros(chosen.value))
const missing = props.meal.items.length - rows.value.length
</script>

<template>
  <div class="rounded-2xl border border-accent bg-surface p-4">
    <div class="font-medium">{{ meal.name }}</div>

    <ul class="mb-3 divide-y divide-border">
      <li v-for="(row, index) in rows" :key="index" class="flex items-center gap-2 py-2">
        <span class="min-w-0 flex-1 truncate" :class="{ 'text-muted line-through': !(row.grams > 0) }">{{ row.food.name }}</span>
        <input
          v-model.number="row.grams"
          type="number"
          step="any"
          inputmode="decimal"
          min="0"
          class="w-20"
          :aria-label="`${row.food.name} grams`"
        />
        <span class="text-sm text-muted">g</span>
        <span class="w-10 text-right text-sm tabular-nums text-muted">{{ round(scale(row.food.per100g, row.grams || 0).kcal) }}</span>
      </li>
    </ul>

    <p v-if="missing" class="mb-3 text-xs text-muted">{{ missing }} deleted food{{ missing > 1 ? 's' : '' }} skipped.</p>

    <div class="mb-4 grid grid-cols-4 gap-2 text-center text-sm tabular-nums">
      <div><div class="font-semibold">{{ round(preview.kcal) }}</div><div class="text-xs text-muted">kcal</div></div>
      <div><div class="font-semibold">{{ round(preview.protein) }}</div><div class="text-xs text-protein">protein</div></div>
      <div><div class="font-semibold">{{ round(preview.carbs) }}</div><div class="text-xs text-carbs">carbs</div></div>
      <div><div class="font-semibold">{{ round(preview.fat) }}</div><div class="text-xs text-fat">fat</div></div>
    </div>

    <div class="flex gap-2">
      <button class="flex-1 rounded-lg border border-border py-2.5" @click="emit('cancel')">Cancel</button>
      <button
        class="flex-1 rounded-lg bg-accent py-2.5 font-medium text-bg disabled:opacity-40"
        :disabled="!chosen.length"
        @click="emit('add', chosen)"
      >
        Add {{ chosen.length }} item{{ chosen.length === 1 ? '' : 's' }}
      </button>
    </div>
  </div>
</template>
