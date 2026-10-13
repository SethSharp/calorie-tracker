<script setup lang="ts">
import { Plus, Utensils } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { db, isLive } from '../lib/db'
import { portionMacros, portions } from '../lib/meals'
import { round } from '../lib/nutrition'

const search = ref('')
const foods = useLiveQuery(() => db.foods.orderBy('name').filter(isLive).toArray(), [])

const meals = useLiveQuery(() => db.meals.filter(isLive).toArray(), [])
const foodsById = computed(() => new Map(foods.value.map((food) => [food.id, food])))

const term = computed(() => search.value.trim().toLowerCase())

const results = computed(() =>
  term.value ? foods.value.filter((food) => `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term.value)) : foods.value,
)

const mealResults = computed(() =>
  meals.value
    .filter((meal) => !term.value || meal.name.toLowerCase().includes(term.value))
    .map((meal) => ({ meal, kcal: portionMacros(portions(meal, foodsById.value)).kcal }))
    .sort((a, b) => a.meal.name.localeCompare(b.meal.name)),
)
</script>

<template>
  <header class="mb-4 flex items-center justify-between">
    <h1 class="text-lg font-semibold">Foods</h1>
    <div class="flex gap-2">
      <RouterLink :to="{ name: 'meal-new' }" class="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-sm">
        <Plus class="size-4" /> Meal
      </RouterLink>
      <RouterLink :to="{ name: 'food-new' }" class="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-sm">
        <Plus class="size-4" /> Food
      </RouterLink>
    </div>
  </header>

  <input v-model="search" type="search" placeholder="Search" class="mb-3 w-full" />

  <template v-if="mealResults.length">
    <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Meals</h2>

    <ul class="mb-4 divide-y divide-border rounded-2xl bg-surface px-4">
      <li v-for="{ meal, kcal } in mealResults" :key="meal.id">
        <RouterLink :to="{ name: 'meal-edit', params: { id: meal.id } }" class="flex items-center justify-between gap-3 py-3">
          <span class="flex min-w-0 items-center gap-2">
            <Utensils class="size-4 shrink-0 text-accent" />
            <span class="truncate">{{ meal.name }}</span>
          </span>
          <span class="shrink-0 text-xs tabular-nums text-muted">{{ meal.items.length }} items · {{ round(kcal) }} kcal</span>
        </RouterLink>
      </li>
    </ul>

    <h2 v-if="results.length" class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Foods</h2>
  </template>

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

  <p v-else-if="!mealResults.length" class="py-8 text-center text-sm text-muted">{{ search ? 'No matches.' : 'No foods yet.' }}</p>
</template>
