<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Food } from '../lib/db'
import { round, scale } from '../lib/nutrition'

const props = defineProps<{ food: Food }>()

const emit = defineEmits<{
  add: [grams: number]
  cancel: []
}>()

const grams = ref(props.food.servingGrams ?? 100)
const preview = computed(() => scale(props.food.per100g, grams.value || 0))
</script>

<template>
  <div class="rounded-2xl border border-accent bg-surface p-4">
    <div class="mb-3">
      <div class="font-medium">{{ food.name }}</div>
      <div v-if="food.brand" class="text-sm text-muted">{{ food.brand }}</div>
    </div>

    <div class="mb-3 flex items-center gap-2">
      <input v-model.number="grams" type="number" step="any" inputmode="decimal" class="w-28" aria-label="Grams" />
      <span class="text-muted">g</span>
      <button
        v-if="food.servingGrams"
        class="ml-auto rounded-lg border border-border px-3 py-2 text-sm"
        @click="grams = food.servingGrams"
      >
        1 serve
      </button>
      <button class="rounded-lg border border-border px-3 py-2 text-sm" :class="{ 'ml-auto': !food.servingGrams }" @click="grams = 100">
        100g
      </button>
    </div>

    <div class="mb-4 grid grid-cols-4 gap-2 text-center text-sm tabular-nums">
      <div><div class="font-semibold">{{ round(preview.kcal) }}</div><div class="text-xs text-muted">kcal</div></div>
      <div><div class="font-semibold">{{ round(preview.protein) }}</div><div class="text-xs text-protein">protein</div></div>
      <div><div class="font-semibold">{{ round(preview.carbs) }}</div><div class="text-xs text-carbs">carbs</div></div>
      <div><div class="font-semibold">{{ round(preview.fat) }}</div><div class="text-xs text-fat">fat</div></div>
    </div>

    <div class="flex gap-2">
      <button class="flex-1 rounded-lg border border-border py-2.5" @click="emit('cancel')">Cancel</button>
      <button class="flex-1 rounded-lg bg-accent py-2.5 font-medium text-bg disabled:opacity-40" :disabled="!grams" @click="emit('add', grams)">
        Add
      </button>
    </div>
  </div>
</template>
