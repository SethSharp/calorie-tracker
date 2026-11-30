<script setup lang="ts">
import { ArrowLeft, Plus, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MacroLine from '../components/MacroLine.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { toDateKey } from '../lib/date'
import { db, isLive, newId, tombstone, type Meal, type Slot } from '../lib/db'
import { logMeal, servingGrams, slotForNow } from '../lib/log'
import { portionMacros, portions } from '../lib/meals'
import { round, scale, scaleBy } from '../lib/nutrition'

const SEARCH_LIMIT = 6

const props = defineProps<{ id?: string }>()

const route = useRoute()
const router = useRouter()

const name = ref('')
const servings = ref(1)
const items = ref<Meal['items']>([])
const search = ref('')

const foods = useLiveQuery(() => db.foods.orderBy('name').filter(isLive).toArray(), [])
const byId = computed(() => new Map(foods.value.map((food) => [food.id, food])))
const total = computed(() => portionMacros(portions({ items: items.value }, byId.value)))
const perServing = computed(() => scaleBy(total.value, 1 / (servings.value || 1)))

const matches = computed(() => {
  const term = search.value.trim().toLowerCase()

  if (!term) return []

  return foods.value.filter((food) => `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term)).slice(0, SEARCH_LIMIT)
})

if (props.id) {
  db.meals.get(props.id).then((meal) => {
    if (!meal || !isLive(meal)) return router.replace({ name: 'foods' })

    name.value = meal.name
    servings.value = meal.servings || 1
    items.value = meal.items.map((item) => ({ ...item }))
  })
}

function addItem(foodId: string) {
  const food = byId.value.get(foodId)

  if (food) items.value.push({ foodId, grams: servingGrams(food) })

  search.value = ''
}

async function save() {
  const values = {
    name: name.value.trim(),
    servings: servings.value > 0 ? servings.value : 1,
    // Plain copies: IndexedDB can't clone the reactive proxies
    items: items.value.filter((item) => item.grams > 0).map(({ foodId, grams }) => ({ foodId, grams })),
    updatedAt: Date.now(),
  }

  if (props.id) {
    await db.meals.update(props.id, values)

    return router.back()
  }

  const meal: Meal = { id: newId(), ...values }
  await db.meals.add(meal)

  // Created while logging, so log one serving and go back with it ready to adjust
  if (route.query.return === 'add') {
    const date = (route.query.date as string | undefined) ?? toDateKey()
    const slot = (route.query.slot as Slot | undefined) ?? slotForNow()

    await logMeal(meal, byId.value, date, slot)

    return router.replace({ name: 'add', query: { date, slot } })
  }

  router.back()
}

async function remove() {
  await db.meals.update(props.id!, tombstone())
  router.back()
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">{{ id ? 'Edit meal' : 'New meal' }}</h1>
  </header>

  <form class="grid gap-4" @submit.prevent="save">
    <section class="grid gap-3 rounded-2xl bg-surface p-4">
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Name</span>
        <input v-model="name" required />
      </label>
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Servings this makes</span>
        <input v-model.number="servings" type="number" step="any" inputmode="decimal" min="0.5" required />
        <span class="text-xs text-muted">Logging adds one serving. You can change how much you ate on the day without touching the meal.</span>
      </label>
    </section>

    <section class="rounded-2xl bg-surface p-4">
      <h2 class="font-medium">Foods</h2>

      <ul v-if="items.length" class="divide-y divide-border">
        <li v-for="(item, index) in items" :key="index" class="flex items-center gap-2 py-2">
          <span class="min-w-0 flex-1 truncate" :class="{ 'text-muted': !byId.get(item.foodId) }">
            {{ byId.get(item.foodId)?.name ?? 'Deleted food' }}
          </span>
          <input
            v-model.number="item.grams"
            type="number"
            step="any"
            inputmode="decimal"
            min="0"
            class="w-20"
            :aria-label="`${byId.get(item.foodId)?.name ?? 'Item'} grams`"
          />
          <span class="text-sm text-muted">g</span>
          <span class="w-10 text-right text-sm tabular-nums text-muted">
            {{ byId.get(item.foodId) ? round(scale(byId.get(item.foodId)!.per100g, item.grams || 0).kcal) : '-' }}
          </span>
          <button type="button" class="-mr-1 p-1 text-muted" aria-label="Remove item" @click="items.splice(index, 1)">
            <X class="size-4" />
          </button>
        </li>
      </ul>

      <input v-model="search" type="search" placeholder="Search your foods to add one" class="mt-2 w-full" @keydown.enter.prevent />

      <ul v-if="matches.length" class="mt-1 divide-y divide-border rounded-lg border border-border">
        <li v-for="food in matches" :key="food.id">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm" @click="addItem(food.id)">
            <span class="min-w-0 truncate">{{ food.name }}<span v-if="food.brand" class="text-muted"> {{ food.brand }}</span></span>
            <Plus class="size-4 shrink-0 text-accent" />
          </button>
        </li>
      </ul>
      <p v-else-if="search.trim()" class="mt-2 text-sm text-muted">No food by that name. Add it under Foods first.</p>
      <p v-else-if="!foods.length" class="mt-2 text-sm text-muted">Meals are built from your foods. Add or scan some first.</p>
    </section>

    <section v-if="items.length" class="grid gap-2 rounded-2xl bg-surface p-4 text-sm">
      <div class="flex items-baseline justify-between gap-3">
        <span class="font-medium">Per serving</span>
        <span class="tabular-nums">{{ round(perServing.kcal) }} kcal</span>
      </div>
      <MacroLine :macros="perServing" class="text-muted" />
      <div v-if="servings > 1" class="flex items-baseline justify-between gap-3 border-t border-border pt-2 text-muted">
        <span>Whole meal</span>
        <span class="tabular-nums">{{ round(total.kcal) }} kcal</span>
      </div>
    </section>

    <button type="submit" class="rounded-lg bg-accent py-3 font-medium text-bg disabled:opacity-40" :disabled="!items.length">Save</button>
    <button v-if="id" type="button" class="py-2 text-sm text-danger" @click="remove">Delete meal</button>
  </form>
</template>
