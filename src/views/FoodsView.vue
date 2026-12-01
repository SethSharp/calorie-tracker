<script setup lang="ts">
import { ArrowLeft, Plus, ScanBarcode, Utensils } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import MacroLine from '../components/MacroLine.vue'
import MacroSplitBar from '../components/MacroSplitBar.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { formatDay } from '../lib/date'
import { db, isLive, type Food, type Meal } from '../lib/db'
import { servingGrams, servingMacros } from '../lib/log'
import { mealServingMacros } from '../lib/meals'
import { formatAmount, MACROS, round } from '../lib/nutrition'

type Sort = 'recent' | 'name' | 'protein' | 'carbs' | 'fat'

const SORTS: { key: Sort; label: string }[] = [
  { key: 'recent', label: 'Recent' },
  { key: 'name', label: 'A-Z' },
  ...MACROS.map((macro) => ({ key: macro.key, label: macro.label })),
]

const router = useRouter()

// Opened cold (the app resumed here), there's nothing to go back to
const back = () => (window.history.state?.back ? router.back() : router.replace({ name: 'add' }))

const search = ref('')
const sort = ref<Sort>('recent')
const scannedOnly = ref(false)

const foods = useLiveQuery(() => db.foods.filter(isLive).toArray(), [])
const meals = useLiveQuery(() => db.meals.filter(isLive).toArray(), [])
const foodsById = computed(() => new Map(foods.value.map((food) => [food.id, food])))

// How often and how recently each food was eaten, on its own or inside a meal
const history = useLiveQuery(async () => {
  const stats = new Map<string, { count: number; last: string }>()

  await db.entries.filter(isLive).each((entry) => {
    for (const foodId of entry.items?.map((item) => item.foodId) ?? (entry.foodId ? [entry.foodId] : [])) {
      const seen = stats.get(foodId)

      stats.set(foodId, { count: (seen?.count ?? 0) + 1, last: seen && seen.last > entry.date ? seen.last : entry.date })
    }
  })

  return stats
}, new Map<string, { count: number; last: string }>())

const term = computed(() => search.value.trim().toLowerCase())
const macroSort = computed(() => MACROS.find((macro) => macro.key === sort.value))
const hasScanned = computed(() => foods.value.some((food) => food.barcode))

const results = computed(() => {
  const macro = macroSort.value?.key
  const lastEaten = (food: Food) => history.value.get(food.id)?.last ?? ''

  return foods.value
    .filter((food) => !scannedOnly.value || food.barcode)
    .filter((food) => !term.value || `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term.value))
    .sort((a, b) => {
      // Macro sorts compare per 100g, so a big serving size can't win on its own
      if (macro) return b.per100g[macro] - a.per100g[macro]
      if (sort.value === 'recent') return lastEaten(b).localeCompare(lastEaten(a)) || b.updatedAt - a.updatedAt

      return a.name.localeCompare(b.name)
    })
})

const mealResults = computed(() =>
  meals.value
    .filter((meal) => !term.value || meal.name.toLowerCase().includes(term.value))
    .map((meal) => ({ meal, macros: mealServingMacros(meal, foodsById.value) }))
    .sort((a, b) => a.meal.name.localeCompare(b.meal.name)),
)

const missing = (meal: Meal) => meal.items.filter((item) => !foodsById.value.has(item.foodId)).length

function historyLine(food: Food) {
  const seen = history.value.get(food.id)

  return seen ? `${seen.count}× · last ${formatDay(seen.last).toLowerCase()}` : 'not logged yet'
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <!-- No longer a tab: reached from Add, so it needs a way back -->
    <button class="-ml-2 p-2" aria-label="Back" @click="back">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="flex-1 text-lg font-semibold">Foods</h1>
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
      <li v-for="{ meal, macros } in mealResults" :key="meal.id">
        <RouterLink :to="{ name: 'meal-edit', params: { id: meal.id } }" class="block py-3">
          <span class="flex items-center justify-between gap-3">
            <span class="flex min-w-0 items-center gap-2">
              <Utensils class="size-4 shrink-0 text-accent" />
              <span class="truncate">{{ meal.name }}</span>
            </span>
            <span class="shrink-0 text-sm tabular-nums">{{ round(macros.kcal) }} kcal</span>
          </span>
          <span class="flex flex-wrap gap-x-2 text-xs text-muted">
            <span>per serving, makes {{ formatAmount(meal.servings || 1) }}</span>
            <span v-if="missing(meal)" class="text-danger">{{ missing(meal) }} deleted food{{ missing(meal) === 1 ? '' : 's' }} left out</span>
            <MacroLine :macros />
          </span>
        </RouterLink>
      </li>
    </ul>
  </template>

  <template v-if="foods.length">
    <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Foods</h2>

    <div class="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
      <button
        v-for="option in SORTS"
        :key="option.key"
        class="shrink-0 rounded-full border px-3 py-1.5 text-sm"
        :class="sort === option.key ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
        :aria-pressed="sort === option.key"
        @click="sort = option.key"
      >
        {{ option.label }}
      </button>
      <button
        v-if="hasScanned"
        class="flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm"
        :class="scannedOnly ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
        :aria-pressed="scannedOnly"
        @click="scannedOnly = !scannedOnly"
      >
        <ScanBarcode class="size-4" /> Scanned
      </button>
    </div>

    <p v-if="macroSort" class="mb-2 text-xs text-muted">Highest {{ macroSort.label.toLowerCase() }} first, per 100g.</p>
  </template>

  <ul v-if="results.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
    <li v-for="food in results" :key="food.id">
      <RouterLink :to="{ name: 'food-edit', params: { id: food.id } }" class="block py-3">
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 truncate">
            {{ food.name }}
            <span v-if="food.brand" class="text-sm text-muted">{{ food.brand }}</span>
          </span>
          <span class="flex shrink-0 items-center gap-1.5 text-sm tabular-nums">
            <ScanBarcode v-if="food.barcode" class="size-3.5 text-muted" aria-label="Scanned" />
            {{ round(macroSort ? food.per100g.kcal : servingMacros(food).kcal) }} kcal
          </span>
        </span>
        <span class="mb-1.5 flex flex-wrap justify-between gap-x-2 text-xs text-muted">
          <span class="flex gap-2">
            <span>per {{ macroSort ? 100 : round(servingGrams(food)) }}g</span>
            <MacroLine :macros="macroSort ? food.per100g : servingMacros(food)" />
          </span>
          <span v-if="!macroSort">{{ historyLine(food) }}</span>
        </span>
        <MacroSplitBar :macros="food.per100g" />
      </RouterLink>
    </li>
  </ul>

  <p v-else-if="!mealResults.length || foods.length" class="py-8 text-center text-sm text-muted">
    {{ search || scannedOnly ? 'No matches.' : 'No foods yet. Scan a barcode or add one with the button above.' }}
  </p>
</template>
