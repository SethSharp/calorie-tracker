<script setup lang="ts">
import { ArrowLeft, Plus, ScanBarcode, Zap } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MacroFields from '../components/MacroFields.vue'
import PortionPicker from '../components/PortionPicker.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { shiftDate, toDateKey } from '../lib/date'
import { db, isLive, newId, type Food, type Macros, type Slot } from '../lib/db'
import { round, scale, ZERO } from '../lib/nutrition'

const SLOT_LABELS: Record<Slot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }

const route = useRoute()
const router = useRouter()

const date = (route.query.date as string | undefined) ?? toDateKey()
const slot = ref<Slot>((route.query.slot as Slot | undefined) ?? slotForNow())

function slotForNow(): Slot {
  const hour = new Date().getHours()

  if (hour < 11) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour >= 17 && hour < 21) return 'dinner'

  return 'snack'
}

const search = ref('')
const selected = ref<Food>()
const quickAdding = ref(false)
const quick = ref({ name: '', macros: { ...ZERO } as Macros })

const foods = useLiveQuery(() => db.foods.filter(isLive).toArray(), [])

// Most recently logged foods first, from the last 30 days
const recentIds = useLiveQuery(async () => {
  const recent = await db.entries.where('date').aboveOrEqual(shiftDate(toDateKey(), -30)).filter(isLive).toArray()

  return [...new Set(recent.sort((a, b) => b.updatedAt - a.updatedAt).flatMap((entry) => entry.foodId ?? []))]
}, [])

const results = computed(() => {
  const term = search.value.trim().toLowerCase()

  if (term) {
    return foods.value
      .filter((food) => `${food.name} ${food.brand ?? ''}`.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const byId = new Map(foods.value.map((food) => [food.id, food]))

  return recentIds.value.flatMap((id) => byId.get(id) ?? []).slice(0, 15)
})

// Returning from "New food" preselects what was just created
const preselect = route.query.food as string | undefined
if (preselect) db.foods.get(preselect).then((food) => (selected.value = food))

const done = () => router.replace({ name: 'today', query: date === toDateKey() ? {} : { date } })

async function addFood(grams: number) {
  const food = selected.value!

  await db.entries.add({
    id: newId(),
    date,
    slot: slot.value,
    foodId: food.id,
    name: food.name,
    grams,
    macros: scale(food.per100g, grams),
    updatedAt: Date.now(),
  })

  done()
}

async function addQuick() {
  await db.entries.add({
    id: newId(),
    date,
    slot: slot.value,
    name: quick.value.name.trim() || 'Quick add',
    macros: { ...quick.value.macros },
    updatedAt: Date.now(),
  })

  done()
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="done">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">Add food</h1>
  </header>

  <div class="mb-4 flex gap-2 overflow-x-auto">
    <button
      v-for="(label, key) in SLOT_LABELS"
      :key="key"
      class="rounded-full border px-3 py-1.5 text-sm"
      :class="slot === key ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
      @click="slot = key"
    >
      {{ label }}
    </button>
  </div>

  <PortionPicker v-if="selected" :key="selected.id" :food="selected" class="mb-4" @add="addFood" @cancel="selected = undefined" />

  <template v-else-if="quickAdding">
    <div class="mb-4 grid gap-3 rounded-2xl bg-surface p-4">
      <input v-model="quick.name" placeholder="Name (optional)" />
      <MacroFields v-model="quick.macros" />
      <div class="flex gap-2">
        <button class="flex-1 rounded-lg border border-border py-2.5" @click="quickAdding = false">Cancel</button>
        <button class="flex-1 rounded-lg bg-accent py-2.5 font-medium text-bg disabled:opacity-40" :disabled="!quick.macros.kcal" @click="addQuick">
          Add
        </button>
      </div>
    </div>
  </template>

  <template v-else>
    <input v-model="search" type="search" placeholder="Search your foods" class="mb-3 w-full" />

    <div class="mb-4 grid grid-cols-3 gap-2">
      <RouterLink
        :to="{ name: 'scan', query: { date, slot } }"
        class="flex items-center justify-center gap-1.5 rounded-lg bg-accent py-2.5 text-sm font-medium text-bg"
      >
        <ScanBarcode class="size-4" /> Scan
      </RouterLink>
      <RouterLink
        :to="{ name: 'food-new', query: { return: 'add', date, slot } }"
        class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm"
      >
        <Plus class="size-4" /> New
      </RouterLink>
      <button class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm" @click="quickAdding = true">
        <Zap class="size-4" /> Quick add
      </button>
    </div>

    <h2 v-if="!search && results.length" class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Recent</h2>

    <ul v-if="results.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
      <li v-for="food in results" :key="food.id">
        <button class="flex w-full items-baseline justify-between gap-3 py-3 text-left" @click="selected = food">
          <span class="min-w-0 truncate">
            {{ food.name }}
            <span v-if="food.brand" class="text-sm text-muted">{{ food.brand }}</span>
          </span>
          <span class="shrink-0 text-xs tabular-nums text-muted">{{ round(food.per100g.kcal) }} / 100g</span>
        </button>
      </li>
    </ul>

    <p v-else class="py-8 text-center text-sm text-muted">
      {{ search ? 'No matches. Add it as a new food.' : 'No foods yet. Add your first one.' }}
    </p>
  </template>
</template>
