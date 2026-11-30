<script setup lang="ts">
import { computed } from 'vue'
import { useSettings } from '../composables/useSettings'
import type { Entry } from '../lib/db'
import { hasMicros, MICROS } from '../lib/micros'
import { formatAmount } from '../lib/nutrition'

const TOP_SOURCES = 3

// The entries for the range being looked at, and how many days in it had anything logged
const props = defineProps<{ entries: Entry[]; days: number }>()

const settings = useSettings()

const covered = computed(() => props.entries.filter((entry) => hasMicros(entry.micros)).length)

const rows = computed(() =>
  MICROS.map((micro) => {
    const bySource = new Map<string, number>()

    for (const entry of props.entries) {
      const amount = entry.micros?.[micro.key]

      if (amount) bySource.set(entry.name, (bySource.get(entry.name) ?? 0) + amount)
    }

    const total = [...bySource.values()].reduce((all, amount) => all + amount, 0)
    const average = total / (props.days || 1)
    const reference = micro.reference(settings.value.profile)

    return {
      ...micro,
      average,
      reference,
      percent: Math.min(100, (average / reference) * 100),
      sources: [...bySource].sort((a, b) => b[1] - a[1]).slice(0, TOP_SOURCES).map(([name]) => name),
    }
  }),
)
</script>

<template>
  <section class="rounded-2xl bg-surface p-4">
    <h3 class="mb-3 font-medium">Vitamins and minerals <span class="text-sm font-normal text-muted">daily average</span></h3>

    <div class="grid gap-3">
      <div v-for="row in rows" :key="row.key">
        <div class="mb-1 flex justify-between text-sm">
          <span>{{ row.label }}</span>
          <span class="tabular-nums">{{ formatAmount(row.average) }} / {{ row.reference }} {{ row.unit }}</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-border">
          <div class="h-full rounded-full bg-accent" :style="{ width: `${row.percent}%` }" />
        </div>
        <p class="mt-1 text-xs text-muted">{{ row.sources.length ? `Mostly from ${row.sources.join(', ')}` : 'No food with a figure for this yet' }}</p>
      </div>
    </div>

    <p class="mt-3 text-xs text-muted">
      Counts {{ covered }} of {{ entries.length }} things logged. The rest have no vitamin figures, so the real totals are higher.
    </p>
  </section>
</template>
