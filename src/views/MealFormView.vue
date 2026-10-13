<script setup lang="ts">
import { ArrowLeft, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLiveQuery } from '../composables/useLiveQuery'
import { db, isLive, newId, tombstone, type Meal } from '../lib/db'
import { portionMacros, portions } from '../lib/meals'
import { round, scale } from '../lib/nutrition'

const props = defineProps<{ id?: string }>()

const route = useRoute()
const router = useRouter()

const name = ref('')
const items = ref<Meal['items']>([])
const adding = ref('')

const foods = useLiveQuery(() => db.foods.orderBy('name').filter(isLive).toArray(), [])
const byId = computed(() => new Map(foods.value.map((food) => [food.id, food])))
const total = computed(() => portionMacros(portions({ items: items.value } as Meal, byId.value)))

if (props.id) {
  db.meals.get(props.id).then((meal) => {
    if (!meal || !isLive(meal)) return router.replace({ name: 'foods' })

    name.value = meal.name
    items.value = meal.items.map((item) => ({ ...item }))
  })
}

function addItem() {
  const food = byId.value.get(adding.value)

  if (food) items.value.push({ foodId: food.id, grams: food.servingGrams ?? 100 })

  adding.value = ''
}

async function save() {
  const values = {
    name: name.value.trim(),
    // Plain copies: IndexedDB can't clone the reactive proxies
    items: items.value.filter((item) => item.grams > 0).map(({ foodId, grams }) => ({ foodId, grams })),
    updatedAt: Date.now(),
  }

  if (props.id) {
    await db.meals.update(props.id, values)

    return router.back()
  }

  const id = newId()
  await db.meals.add({ id, ...values })

  // Created from Add, so go straight back with the new meal ready to log
  if (route.query.return === 'add') {
    return router.replace({ name: 'add', query: { date: route.query.date, slot: route.query.slot, meal: id } })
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
    </section>

    <section class="rounded-2xl bg-surface p-4">
      <div class="flex items-baseline justify-between">
        <h2 class="font-medium">Items</h2>
        <span class="text-sm tabular-nums text-muted">{{ round(total.kcal) }} kcal</span>
      </div>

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

      <select v-model="adding" class="mt-2 w-full rounded-lg border border-border bg-bg px-3 py-2 text-base" @change="addItem">
        <option value="" disabled>Add a food…</option>
        <option v-for="food in foods" :key="food.id" :value="food.id">{{ food.name }}{{ food.brand ? ` (${food.brand})` : '' }}</option>
      </select>
    </section>

    <button type="submit" class="rounded-lg bg-accent py-3 font-medium text-bg disabled:opacity-40" :disabled="!items.length">Save</button>
    <button v-if="id" type="button" class="py-2 text-sm text-danger" @click="remove">Delete meal</button>
  </form>
</template>
