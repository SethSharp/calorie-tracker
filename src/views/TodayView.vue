<script setup lang="ts">
import { Droplet, Plus } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AlcoholCard from '../components/AlcoholCard.vue'
import CheckinCard from '../components/CheckinCard.vue'
import DayStrip from '../components/DayStrip.vue'
import EntryRow from '../components/EntryRow.vue'
import MacroBreakdown from '../components/MacroBreakdown.vue'
import MacroLine from '../components/MacroLine.vue'
import MicrosCard from '../components/MicrosCard.vue'
import PhotoQuick from '../components/PhotoQuick.vue'
import ProgressBar from '../components/ProgressBar.vue'
import WaistQuick from '../components/WaistQuick.vue'
import WeightQuick from '../components/WeightQuick.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useMeasureDue } from '../composables/useMeasureDue'
import { useSettings } from '../composables/useSettings'
import { useToday } from '../composables/useToday'
import { useTargets } from '../composables/useTargets'
import { formatDay, isDateKey } from '../lib/date'
import { db, isLive, newId, tombstone } from '../lib/db'
import { byLoggedAt, contributions, SLOTS } from '../lib/log'
import { MACROS, round, sum } from '../lib/nutrition'

const GLASS_ML = 250

const route = useRoute()
const router = useRouter()
const settings = useSettings()
const { targetsOn } = useTargets()

const today = useToday()
// A mangled ?date= falls back to today rather than feeding NaN into the date maths
const date = computed(() => (isDateKey(route.query.date) ? route.query.date : today.value))
const targets = computed(() => targetsOn(date.value))
const { showWaist, showPhoto } = useMeasureDue(date)

const entries = useLiveQuery(
  async () => (await db.entries.where('date').equals(date.value).filter(isLive).toArray()).sort(byLoggedAt),
  [],
  date,
)

const water = useLiveQuery(() => db.water.where('date').equals(date.value).filter(isLive).sortBy('updatedAt'), [], date)

const totals = computed(() => sum(entries.value.map((entry) => entry.macros)))
const remaining = computed(() => targets.value.kcal - totals.value.kcal)
const waterMl = computed(() => water.value.reduce((total, glass) => total + glass.ml, 0))
const eaten = computed(() => contributions(entries.value))

const bySlot = computed(() =>
  SLOTS.map((slot) => {
    const items = entries.value.filter((entry) => entry.slot === slot.key)

    return { ...slot, items, macros: sum(items.map((entry) => entry.macros)) }
  }),
)

const goTo = (day: string) => router.replace({ query: day === today.value ? {} : { date: day } })

const addWater = () => db.water.add({ id: newId(), date: date.value, ml: GLASS_ML, updatedAt: Date.now() })

function removeWater() {
  const last = water.value.at(-1)

  if (last) db.water.update(last.id, tombstone())
}
</script>

<template>
  <header class="mb-3 flex items-center justify-between">
    <h1 class="text-lg font-semibold">{{ formatDay(date) }}</h1>
    <button v-if="date !== today" class="rounded-lg border border-border px-2.5 py-1 text-sm text-accent" @click="goTo(today)">Today</button>
  </header>

  <DayStrip class="mb-4" :date @select="goTo" />

  <section class="mb-4 rounded-2xl bg-surface p-4">
    <div class="mb-4 text-center">
      <div class="text-4xl font-bold tabular-nums" :class="remaining < 0 ? 'text-danger' : ''">
        {{ round(Math.abs(remaining)) }}
      </div>
      <div class="text-sm text-muted">
        {{ remaining < 0 ? 'over' : 'remaining' }} · {{ round(totals.kcal) }} of {{ targets.kcal }} kcal
      </div>
    </div>

    <div class="grid gap-3">
      <ProgressBar
        v-for="macro in MACROS"
        :key="macro.key"
        :label="macro.label"
        :value="totals[macro.key]"
        :target="targets[macro.key]"
        :colour="macro.colour"
      />
    </div>
  </section>

  <section v-for="slot in bySlot" :key="slot.key" class="mb-3 rounded-2xl bg-surface p-4">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium">
          {{ slot.label }}
          <span v-if="slot.items.length" class="ml-1 text-sm font-normal tabular-nums text-muted">{{ round(slot.macros.kcal) }} kcal</span>
        </h2>
        <MacroLine v-if="slot.items.length" :macros="slot.macros" class="text-xs text-muted" />
      </div>
      <RouterLink
        :to="{ name: 'add', query: { date, slot: slot.key } }"
        class="-mr-1 shrink-0 rounded-full bg-accent-soft p-2 text-accent"
        :aria-label="`Add to ${slot.label}`"
      >
        <Plus class="size-5" />
      </RouterLink>
    </div>

    <ul v-if="slot.items.length" class="mt-1 divide-y divide-border">
      <EntryRow v-for="entry in slot.items" :key="entry.id" :entry />
    </ul>
  </section>

  <section v-if="eaten.length" class="mb-3 rounded-2xl bg-surface p-4">
    <h2 class="mb-3 font-medium">Where it came from</h2>
    <MacroBreakdown :key="date" :items="eaten" />
  </section>

  <MicrosCard v-if="entries.length" :key="date" class="mb-3" :date :entries />

  <AlcoholCard class="mb-3" :entries />

  <section class="mb-3 flex items-center gap-3 rounded-2xl bg-surface p-4">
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

  <template v-if="date <= today">
    <WeightQuick :key="`weight-${date}`" class="mb-3" :date />
    <WaistQuick v-if="showWaist" :key="`waist-${date}`" class="mb-3" :date />
    <PhotoQuick v-if="showPhoto" :key="`photo-${date}`" class="mb-3" :date />
    <CheckinCard :key="`checkin-${date}`" :date />
  </template>
</template>
