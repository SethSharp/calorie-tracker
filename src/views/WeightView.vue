<script setup lang="ts">
import { computed, ref } from 'vue'
import WeightChart from '../components/WeightChart.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { formatDay, shiftDate, toDateKey } from '../lib/date'
import { db, isLive, newId, tombstone } from '../lib/db'
import { weightTrend } from '../lib/trend'

const RANGES = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: 'All', days: undefined },
]

const weights = useLiveQuery(() => db.weights.filter(isLive).toArray(), [])
const trend = computed(() => weightTrend(weights.value))

const range = ref<number | undefined>(30)
const visible = computed(() => {
  const days = range.value

  return days ? trend.value.filter((point) => point.date >= shiftDate(toDateKey(), -days)) : trend.value
})

const latest = computed(() => trend.value.at(-1))
const weekChange = computed(() => {
  const weekAgo = trend.value.findLast((point) => point.date <= shiftDate(toDateKey(), -7))

  return latest.value && weekAgo ? latest.value.trend - weekAgo.trend : undefined
})

const recent = computed(() => [...trend.value].reverse().slice(0, 14))

const kg = ref<number>()

// One weigh-in per day: re-entering today's replaces it
async function save() {
  if (!kg.value) return

  const date = toDateKey()
  const existing = weights.value.find((weight) => weight.date === date)

  if (existing) {
    await db.weights.update(existing.id, { kg: kg.value, updatedAt: Date.now() })
  } else {
    await db.weights.add({ id: newId(), date, kg: kg.value, updatedAt: Date.now() })
  }

  kg.value = undefined
}

function remove(date: string) {
  const weight = weights.value.find((w) => w.date === date)

  if (weight) db.weights.update(weight.id, tombstone())
}
</script>

<template>
  <h1 class="mb-4 text-lg font-semibold">Weight</h1>

  <form class="mb-4 flex gap-2" @submit.prevent="save">
    <input v-model.number="kg" type="number" inputmode="decimal" step="0.1" min="0" placeholder="Today's weight (kg)" class="flex-1" />
    <button type="submit" class="rounded-lg bg-accent px-4 font-medium text-bg disabled:opacity-40" :disabled="!kg">Save</button>
  </form>

  <section v-if="latest" class="mb-4 rounded-2xl bg-surface p-4">
    <div class="mb-3 flex items-end justify-between">
      <div>
        <div class="text-3xl font-bold tabular-nums">{{ latest.trend.toFixed(1) }}<span class="text-base font-normal text-muted"> kg</span></div>
        <div class="text-sm text-muted">
          trend<template v-if="weekChange !== undefined">
            · {{ weekChange > 0 ? '+' : '' }}{{ weekChange.toFixed(1) }} kg this week</template
          >
        </div>
      </div>
      <div class="flex gap-1">
        <button
          v-for="option in RANGES"
          :key="option.label"
          class="rounded-md px-2 py-1 text-xs"
          :class="range === option.days ? 'bg-accent-soft text-accent' : 'text-muted'"
          @click="range = option.days"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <WeightChart v-if="visible.length > 1" :points="visible" />
    <p v-else class="py-6 text-center text-sm text-muted">A couple more weigh-ins and the trend appears.</p>
  </section>

  <ul v-if="recent.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
    <li v-for="point in recent" :key="point.date" class="flex items-center justify-between py-2.5 text-sm">
      <span>{{ formatDay(point.date) }}</span>
      <span class="flex items-center gap-3 tabular-nums">
        {{ point.kg.toFixed(1) }} kg
        <button class="text-xs text-danger" @click="remove(point.date)">Delete</button>
      </span>
    </li>
  </ul>
</template>
