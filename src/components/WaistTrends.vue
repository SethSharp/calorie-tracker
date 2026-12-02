<script setup lang="ts">
import { computed } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useToday } from '../composables/useToday'
import { formatDay, shiftDate } from '../lib/date'
import { db, isLive, tombstone } from '../lib/db'
import LiftChart from './LiftChart.vue'

const RECENT = 8

const today = useToday()

const waists = useLiveQuery(() => db.waists.orderBy('date').filter(isLive).toArray(), [])

const first = computed(() => waists.value[0])
const latest = computed(() => waists.value.at(-1))
const points = computed(() => waists.value.map((waist) => ({ date: waist.date, value: waist.cm })))
const recent = computed(() => [...waists.value].reverse().slice(0, RECENT))

// Raw readings, unlike weight: a tape measure once a week has no daily noise to smooth out
function changeSince(days: number) {
  const then = waists.value.findLast((waist) => waist.date <= shiftDate(today.value, -days))

  return latest.value && then && then !== latest.value ? latest.value.cm - then.cm : undefined
}

const stats = computed(() => [
  { label: '30 days', change: changeSince(30) },
  { label: '90 days', change: changeSince(90) },
  { label: 'Since start', change: latest.value && first.value !== latest.value ? latest.value.cm - first.value.cm : undefined },
])

const signed = (cm: number) => `${cm > 0 ? '+' : ''}${cm.toFixed(1)}`

const remove = (id: string) => db.waists.update(id, tombstone())
</script>

<template>
  <template v-if="latest">
    <section class="mb-3 rounded-2xl bg-surface p-4">
      <div class="mb-3">
        <div class="text-3xl font-bold tabular-nums">{{ latest.cm.toFixed(1) }}<span class="text-base font-normal text-muted"> cm</span></div>
        <div class="text-sm text-muted">measured {{ formatDay(latest.date).toLowerCase() }}</div>
      </div>

      <LiftChart v-if="points.length > 1" :points unit="cm" label="Waist" />
      <p v-else class="py-6 text-center text-sm text-muted">One measurement so far. The chart starts with the second.</p>

      <dl class="mt-3 grid grid-cols-3 gap-2 text-center">
        <div v-for="stat in stats" :key="stat.label" class="rounded-lg bg-bg px-1 py-2">
          <dd class="font-semibold tabular-nums">{{ stat.change === undefined ? '-' : `${signed(stat.change)} cm` }}</dd>
          <dt class="text-xs text-muted">{{ stat.label }}</dt>
        </div>
      </dl>
    </section>

    <ul class="divide-y divide-border rounded-2xl bg-surface px-4">
      <li v-for="waist in recent" :key="waist.id" class="flex items-center justify-between py-2.5 text-sm">
        <span>{{ formatDay(waist.date) }}</span>
        <span class="flex items-center gap-3 tabular-nums">
          {{ waist.cm.toFixed(1) }} cm
          <button class="text-xs text-danger" @click="remove(waist.id)">Delete</button>
        </span>
      </li>
    </ul>
  </template>

  <p v-else class="rounded-2xl bg-surface p-6 text-center text-sm text-muted">
    Measure round your navel on the Today tab on your measure day, first thing in the morning.
  </p>
</template>
