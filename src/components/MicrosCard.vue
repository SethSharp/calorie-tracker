<script setup lang="ts">
import { computed } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useSettings } from '../composables/useSettings'
import { db, isLive, type Entry } from '../lib/db'
import { hasMicros, MICROS, sumMicros } from '../lib/micros'
import { formatAmount } from '../lib/nutrition'

const props = defineProps<{ date: string; entries: Entry[] }>()

const settings = useSettings()
const checkin = useLiveQuery(() => db.checkins.get(`checkin-${props.date}`), undefined)

const totals = computed(() => sumMicros(props.entries.map((entry) => entry.micros)) ?? {})
const covered = computed(() => props.entries.filter((entry) => hasMicros(entry.micros)).length)
const sunlight = computed(() => (checkin.value && isLive(checkin.value) ? checkin.value.sunlightMin : undefined))

const rows = computed(() =>
  MICROS.map((micro) => {
    const value = totals.value[micro.key]
    const reference = micro.reference(settings.value.profile)

    return { ...micro, value, reference, percent: Math.min(100, ((value ?? 0) / reference) * 100) }
  }),
)
</script>

<template>
  <section class="rounded-2xl bg-surface p-4">
    <h2 class="mb-3 font-medium">Vitamins and minerals</h2>

    <div class="grid gap-3">
      <div v-for="row in rows" :key="row.key">
        <div class="mb-1 flex justify-between text-xs">
          <span class="text-muted">{{ row.label }}</span>
          <span class="tabular-nums">{{ row.value === undefined ? 'no data' : formatAmount(row.value) }} / {{ row.reference }} {{ row.unit }}</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-border">
          <div class="h-full rounded-full bg-accent transition-[width]" :style="{ width: `${row.percent}%` }" />
        </div>
        <p v-if="row.key === 'vitaminDUg' && sunlight" class="mt-1 text-xs text-muted">
          Plus {{ sunlight }} min of sunlight, which is where most vitamin D comes from.
        </p>
      </div>
    </div>

    <p class="mt-3 text-xs text-muted">
      Counts {{ covered }} of {{ entries.length }} things logged. The rest have no vitamin figures, so the real totals are higher. Add them
      under a food's "Vitamins and minerals".
    </p>
  </section>
</template>
