<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { db, isLive } from '../lib/db'
import { round } from '../lib/nutrition'

const search = ref('')
const foods = useLiveQuery(() => db.foods.orderBy('name').filter(isLive).toArray(), [])

const results = computed(() => {
  const term = search.value.trim().toLowerCase()

  return term ? foods.value.filter((food) => `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term)) : foods.value
})
</script>

<template>
  <header class="mb-4 flex items-center justify-between">
    <h1 class="text-lg font-semibold">Foods</h1>
    <RouterLink :to="{ name: 'food-new' }" class="-mr-1 rounded-lg p-1.5 text-accent" aria-label="New food">
      <Plus class="size-5" />
    </RouterLink>
  </header>

  <input v-model="search" type="search" placeholder="Search" class="mb-3 w-full" />

  <ul v-if="results.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
    <li v-for="food in results" :key="food.id">
      <RouterLink :to="{ name: 'food-edit', params: { id: food.id } }" class="flex items-baseline justify-between gap-3 py-3">
        <span class="min-w-0 truncate">
          {{ food.name }}
          <span v-if="food.brand" class="text-sm text-muted">{{ food.brand }}</span>
        </span>
        <span class="shrink-0 text-xs tabular-nums text-muted">{{ round(food.per100g.kcal) }} / 100g</span>
      </RouterLink>
    </li>
  </ul>

  <p v-else class="py-8 text-center text-sm text-muted">{{ search ? 'No matches.' : 'No foods yet.' }}</p>
</template>
