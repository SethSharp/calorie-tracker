<script setup lang="ts">
import { Apple, ArrowLeft, Plus, ScanBarcode, Utensils, Zap } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LogRow from '../components/LogRow.vue'
import MacroFields from '../components/MacroFields.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { formatDay, shiftDate, toDateKey } from '../lib/date'
import { db, isLive, newId, type Food, type Macros, type Meal, type Slot } from '../lib/db'
import { logFood, logMeal, servingGrams, servingMacros, slotForNow, SLOTS } from '../lib/log'
import { mealServingMacros } from '../lib/meals'
import { formatAmount, numbers, round, sum, ZERO } from '../lib/nutrition'

const UNSEARCHED_LIMIT = 30

const route = useRoute()
const router = useRouter()

const date = (route.query.date as string | undefined) ?? toDateKey()
const slot = ref<Slot>((route.query.slot as Slot | undefined) ?? slotForNow())

const search = ref('')
const quickAdding = ref(false)
const quick = ref({ name: '', macros: { ...ZERO } as Macros })

const foods = useLiveQuery(() => db.foods.filter(isLive).toArray(), [])
const meals = useLiveQuery(() => db.meals.filter(isLive).toArray(), [])
const foodsById = computed(() => new Map(foods.value.map((food) => [food.id, food])))

// What's already in this slot, so each row can show and adjust its servings in place
const logged = useLiveQuery(
  async () => (await db.entries.where('date').equals(date).filter(isLive).toArray()).filter((entry) => entry.slot === slot.value),
  [],
  slot,
)

const entryByFood = computed(() => new Map(logged.value.flatMap((entry) => (entry.foodId ? [[entry.foodId, entry]] : []))))
const entryByMeal = computed(() => new Map(logged.value.flatMap((entry) => (entry.mealId ? [[entry.mealId, entry]] : []))))
const slotKcal = computed(() => sum(logged.value.map((entry) => entry.macros)).kcal)

// Food id to its position in the last 30 days of logging, most recent first
const recency = useLiveQuery(async () => {
  const recent = await db.entries.where('date').aboveOrEqual(shiftDate(toDateKey(), -30)).filter(isLive).toArray()
  const ids = recent
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((entry) => entry.items?.map((item) => item.foodId) ?? entry.foodId ?? [])

  return new Map([...new Set(ids)].map((id, index) => [id, index]))
}, new Map<string, number>())

const term = computed(() => search.value.trim().toLowerCase())

const results = computed(() => {
  const rank = (food: Food) => recency.value.get(food.id) ?? Infinity

  if (term.value) {
    return foods.value
      .filter((food) => `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term.value))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  // Recently eaten first, then the rest of the library
  return [...foods.value].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, UNSEARCHED_LIMIT)
})

// Saved meals are few, so they all show above the foods until a search narrows them
const mealResults = computed(() =>
  meals.value
    .filter((meal) => !term.value || meal.name.toLowerCase().includes(term.value))
    .map((meal) => ({ meal, macros: mealServingMacros(meal, foodsById.value) }))
    .sort((a, b) => a.meal.name.localeCompare(b.meal.name)),
)

// A meal whose food was deleted still logs, but smaller than it was. Say so before it's tapped
function mealDetail(meal: Meal) {
  const missing = meal.items.filter((item) => !foodsById.value.has(item.foodId)).length
  const size = meal.servings > 1 ? `1 of ${formatAmount(meal.servings)} servings` : '1 serving'

  return missing ? `${size} · ${missing} deleted food${missing === 1 ? '' : 's'} left out` : size
}

const done = () => router.replace({ name: 'today', query: date === toDateKey() ? {} : { date } })

async function addQuick() {
  const now = Date.now()

  await db.entries.add({
    id: newId(),
    date,
    slot: slot.value,
    name: quick.value.name.trim() || 'Quick add',
    servings: 1,
    macros: numbers(quick.value.macros),
    loggedAt: now,
    updatedAt: now,
  })

  quick.value = { name: '', macros: { ...ZERO } }
  quickAdding.value = false
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="done">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="min-w-0 flex-1 truncate text-lg font-semibold">Add to {{ formatDay(date) === 'Today' ? 'today' : formatDay(date) }}</h1>
    <RouterLink :to="{ name: 'foods' }" class="flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-sm">
      <Apple class="size-4" /> Library
    </RouterLink>
    <RouterLink
      :to="{ name: 'scan', query: { date, slot } }"
      class="flex shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-sm font-medium text-bg"
    >
      <ScanBarcode class="size-4" /> Scan
    </RouterLink>
  </header>

  <div class="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
    <button
      v-for="option in SLOTS"
      :key="option.key"
      class="rounded-full border px-3 py-1.5 text-sm"
      :class="slot === option.key ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
      @click="slot = option.key"
    >
      {{ option.label }}
    </button>
  </div>

  <div v-if="quickAdding" class="mb-4 grid gap-3 rounded-2xl bg-surface p-4">
    <input v-model="quick.name" placeholder="Name (optional)" />
    <MacroFields v-model="quick.macros" />
    <div class="flex gap-2">
      <button class="flex-1 rounded-lg border border-border py-2.5" @click="quickAdding = false">Cancel</button>
      <button class="flex-1 rounded-lg bg-accent py-2.5 font-medium text-bg disabled:opacity-40" :disabled="!quick.macros.kcal" @click="addQuick">
        Add
      </button>
    </div>
  </div>

  <template v-else>
    <input v-model="search" type="search" placeholder="Search foods and meals" class="mb-3 w-full" />

    <div class="mb-4 grid grid-cols-3 gap-2">
      <button class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm" @click="quickAdding = true">
        <Zap class="size-4" /> Quick add
      </button>
      <RouterLink
        :to="{ name: 'food-new', query: { return: 'add', date, slot } }"
        class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm"
      >
        <Plus class="size-4" /> New food
      </RouterLink>
      <RouterLink
        :to="{ name: 'meal-new', query: { return: 'add', date, slot } }"
        class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm"
      >
        <Utensils class="size-4" /> New meal
      </RouterLink>
    </div>

    <p class="mb-3 text-xs text-muted">Tap to add one serving, then adjust it with the stepper.</p>

    <template v-if="mealResults.length">
      <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Meals</h2>

      <ul class="mb-4 divide-y divide-border rounded-2xl bg-surface px-4">
        <LogRow
          v-for="{ meal, macros } in mealResults"
          :key="meal.id"
          :name="meal.name"
          :detail="mealDetail(meal)"
          :macros
          :entry="entryByMeal.get(meal.id)"
          @add="logMeal(meal, foodsById, date, slot)"
        >
          <template #icon><Utensils class="size-4 shrink-0 text-accent" /></template>
        </LogRow>
      </ul>
    </template>

    <h2 v-if="results.length" class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Foods</h2>

    <ul v-if="results.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
      <LogRow
        v-for="food in results"
        :key="food.id"
        :name="food.brand ? `${food.name} (${food.brand})` : food.name"
        :detail="`per ${round(servingGrams(food))}g`"
        :macros="servingMacros(food)"
        :entry="entryByFood.get(food.id)"
        @add="logFood(food, date, slot)"
      />
    </ul>

    <p v-else-if="!mealResults.length" class="py-8 text-center text-sm text-muted">
      {{ search ? 'No matches. Add it as a new food.' : 'No foods yet. Scan a barcode or add your first one.' }}
    </p>
  </template>

  <!-- Sits above the tab bar so finishing is always one tap away -->
  <div
    v-if="logged.length"
    class="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-md items-center justify-between rounded-xl bg-text px-4 py-2.5 text-sm text-bg shadow-lg"
  >
    <span class="tabular-nums">{{ logged.length }} item{{ logged.length === 1 ? '' : 's' }} · {{ round(slotKcal) }} kcal</span>
    <button class="rounded-lg bg-bg px-3 py-1.5 font-semibold text-text" @click="done">Done</button>
  </div>
</template>
