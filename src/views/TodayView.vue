<script setup lang="ts">
import { BookmarkPlus, ChevronLeft, ChevronRight, Droplet, Plus } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EntryRow from '../components/EntryRow.vue'
import ProgressBar from '../components/ProgressBar.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useSettings } from '../composables/useSettings'
import { formatDay, shiftDate, toDateKey } from '../lib/date'
import { db, isLive, newId, tombstone, type Entry, type Slot } from '../lib/db'
import { MACROS, round, sum } from '../lib/nutrition'

const SLOTS: { key: Slot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snacks' },
]

const GLASS_ML = 250

const route = useRoute()
const router = useRouter()
const settings = useSettings()

const date = computed(() => (route.query.date as string | undefined) ?? toDateKey())
const isToday = computed(() => date.value === toDateKey())

const entries = useLiveQuery(
  () => db.entries.where('date').equals(date.value).filter(isLive).sortBy('updatedAt'),
  [],
  date,
)

const water = useLiveQuery(() => db.water.where('date').equals(date.value).filter(isLive).sortBy('updatedAt'), [], date)

const totals = computed(() => sum(entries.value.map((entry) => entry.macros)))
const remaining = computed(() => settings.value.targets.kcal - totals.value.kcal)
const waterMl = computed(() => water.value.reduce((total, glass) => total + glass.ml, 0))

const bySlot = computed(() =>
  SLOTS.map((slot) => {
    const items = entries.value.filter((entry) => entry.slot === slot.key)

    return { ...slot, items, kcal: sum(items.map((entry) => entry.macros)).kcal }
  }),
)

function goTo(days: number) {
  const next = shiftDate(date.value, days)

  router.replace({ query: next === toDateKey() ? {} : { date: next } })
}

const addWater = () => db.water.add({ id: newId(), date: date.value, ml: GLASS_ML, updatedAt: Date.now() })

const savingSlot = ref<Slot>()
const savedSlot = ref<Slot>()
const mealName = ref('')

// Only entries backed by a saved food can go into a meal. Quick adds have no food to scale
const isFoodEntry = (entry: Entry) => !!entry.foodId && !!entry.grams

function startSaving(slot: { key: Slot; label: string }) {
  savingSlot.value = slot.key
  mealName.value = `Usual ${slot.label.toLowerCase()}`
}

async function saveMeal(items: Entry[]) {
  await db.meals.add({
    id: newId(),
    name: mealName.value.trim(),
    items: items.filter(isFoodEntry).map((entry) => ({ foodId: entry.foodId!, grams: entry.grams! })),
    updatedAt: Date.now(),
  })

  savedSlot.value = savingSlot.value
  savingSlot.value = undefined
  window.setTimeout(() => (savedSlot.value = undefined), 2500)
}

function removeWater() {
  const last = water.value.at(-1)

  if (last) db.water.update(last.id, tombstone())
}
</script>

<template>
  <header class="mb-4 flex items-center justify-between">
    <button class="-ml-2 p-2" aria-label="Previous day" @click="goTo(-1)">
      <ChevronLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">{{ formatDay(date) }}</h1>
    <button class="-mr-2 p-2 disabled:opacity-30" aria-label="Next day" :disabled="isToday" @click="goTo(1)">
      <ChevronRight class="size-5" />
    </button>
  </header>

  <section class="mb-4 rounded-2xl bg-surface p-4">
    <div class="mb-4 text-center">
      <div class="text-4xl font-bold tabular-nums" :class="remaining < 0 ? 'text-danger' : ''">
        {{ round(Math.abs(remaining)) }}
      </div>
      <div class="text-sm text-muted">
        {{ remaining < 0 ? 'over' : 'remaining' }} · {{ round(totals.kcal) }} of {{ settings.targets.kcal }} kcal
      </div>
    </div>

    <div class="grid gap-3">
      <ProgressBar
        v-for="macro in MACROS"
        :key="macro.key"
        :label="macro.label"
        :value="totals[macro.key]"
        :target="settings.targets[macro.key]"
        :colour="macro.colour"
      />
    </div>
  </section>

  <section class="mb-4 flex items-center gap-3 rounded-2xl bg-surface p-4">
    <Droplet class="size-5 text-water" />
    <div class="flex-1">
      <ProgressBar label="Water" :value="waterMl" :target="settings.waterMl" colour="bg-water" unit="ml" />
    </div>
    <button
      class="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-30"
      :disabled="!water.length"
      aria-label="Remove a glass"
      @click="removeWater"
    >
      −
    </button>
    <button class="rounded-lg bg-water px-3 py-2 text-sm font-medium text-bg" @click="addWater">+{{ GLASS_ML }}</button>
  </section>

  <section v-for="slot in bySlot" :key="slot.key" class="mb-3 rounded-2xl bg-surface p-4">
    <div class="flex items-center justify-between">
      <h2 class="font-medium">
        {{ slot.label }}
        <span v-if="slot.kcal" class="ml-1 text-sm font-normal tabular-nums text-muted">{{ round(slot.kcal) }}</span>
      </h2>
      <div class="-mr-1 flex items-center">
        <button
          v-if="slot.items.some(isFoodEntry)"
          class="rounded-lg p-1.5 text-muted"
          :aria-label="`Save ${slot.label} as a meal`"
          @click="startSaving(slot)"
        >
          <BookmarkPlus class="size-5" />
        </button>
        <RouterLink :to="{ name: 'add', query: { date, slot: slot.key } }" class="rounded-lg p-1.5 text-accent" :aria-label="`Add to ${slot.label}`">
          <Plus class="size-5" />
        </RouterLink>
      </div>
    </div>

    <form v-if="savingSlot === slot.key" class="mt-2 grid gap-2" @submit.prevent="saveMeal(slot.items)">
      <div class="flex gap-2">
        <input v-model="mealName" required aria-label="Meal name" />
        <button type="button" class="shrink-0 rounded-lg border border-border px-3 text-sm" @click="savingSlot = undefined">Cancel</button>
        <button class="shrink-0 rounded-lg bg-accent px-3 text-sm font-medium text-bg">Save</button>
      </div>
      <p v-if="!slot.items.every(isFoodEntry)" class="text-xs text-muted">Quick adds aren't included in meals.</p>
    </form>

    <p v-if="savedSlot === slot.key" class="mt-2 text-sm text-accent">Saved as a meal. Find it in Add.</p>

    <ul v-if="slot.items.length" class="mt-1 divide-y divide-border">
      <EntryRow v-for="entry in slot.items" :key="entry.id" :entry="entry" />
    </ul>
  </section>
</template>
