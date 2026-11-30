<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Entry } from '../lib/db'
import { setGrams, setServings } from '../lib/log'
import { formatAmount, round } from '../lib/nutrition'
import MacroLine from './MacroLine.vue'
import ServingStepper from './ServingStepper.vue'

const props = defineProps<{ entry: Entry }>()

const open = ref(false)
const servings = computed(() => props.entry.servings ?? 1)

const amount = computed(() => {
  const count = `${formatAmount(servings.value)} serving${servings.value === 1 ? '' : 's'}`

  if (props.entry.grams) return servings.value === 1 ? `${round(props.entry.grams)}g` : `${count}, ${round(props.entry.grams)}g`

  return props.entry.mealId ? count : ''
})

function changeGrams(event: Event) {
  const grams = Number((event.target as HTMLInputElement).value)

  if (grams > 0) setGrams(props.entry, grams)
}
</script>

<template>
  <li class="py-2.5">
    <button class="flex w-full items-start justify-between gap-3 text-left" :aria-expanded="open" @click="open = !open">
      <span class="min-w-0">
        <span class="block truncate">{{ entry.name }}</span>
        <span class="flex flex-wrap gap-x-2 text-xs text-muted">
          <span v-if="amount">{{ amount }}</span>
          <MacroLine :macros="entry.macros" />
        </span>
      </span>
      <span class="shrink-0 text-sm tabular-nums">{{ round(entry.macros.kcal) }}</span>
    </button>

    <div v-if="open" class="mt-2 grid gap-2">
      <ul v-if="entry.items" class="rounded-lg bg-bg px-3 py-1 text-sm">
        <li v-for="item in entry.items" :key="item.foodId" class="flex justify-between gap-3 py-1">
          <span class="min-w-0 truncate">{{ item.name }} <span class="text-xs text-muted">{{ round(item.grams) }}g</span></span>
          <span class="shrink-0 tabular-nums text-muted">{{ round(item.macros.kcal) }}</span>
        </li>
      </ul>

      <div class="flex items-center gap-2">
        <ServingStepper :model-value="servings" @update:model-value="setServings(entry, $event)" />
        <span class="text-sm text-muted">servings</span>

        <label v-if="entry.grams" class="ml-auto flex items-center gap-1.5 text-sm text-muted">
          <input
            :value="round(entry.grams)"
            type="number"
            step="any"
            min="0"
            inputmode="decimal"
            class="w-20"
            aria-label="Grams"
            @change="changeGrams"
          />
          g
        </label>

        <button class="px-2 py-2 text-sm text-danger" :class="{ 'ml-auto': !entry.grams }" @click="setServings(entry, 0)">Delete</button>
      </div>
    </div>
  </li>
</template>
