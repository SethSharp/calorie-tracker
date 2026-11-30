<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDay } from '../lib/date'
import { round } from '../lib/nutrition'

// Each day carries its own target, because targets change over time
const props = defineProps<{ days: { date: string; kcal: number; target: number }[] }>()

const selected = ref<string>()

const ceiling = computed(() => Math.max(...props.days.flatMap((day) => [day.kcal, day.target])) * 1.08 || 1)
const picked = computed(() => props.days.find((day) => day.date === selected.value))
</script>

<template>
  <div>
    <p class="mb-2 h-5 text-sm tabular-nums" aria-live="polite">
      <template v-if="picked">
        {{ formatDay(picked.date) }}:
        <strong>{{ picked.kcal ? `${round(picked.kcal)} of ${picked.target} kcal` : 'nothing logged' }}</strong>
      </template>
      <span v-else class="text-muted">Tap a bar for the day</span>
    </p>

    <div class="flex h-32 items-end" role="img" aria-label="Calories per day against each day's target">
      <button
        v-for="day in days"
        :key="day.date"
        class="relative flex h-full flex-1 items-end justify-center px-px"
        :aria-label="`${formatDay(day.date)}: ${round(day.kcal)} of ${day.target} kcal`"
        @click="selected = day.date"
        @mouseenter="selected = day.date"
      >
        <span
          class="w-full max-w-3 rounded-t bg-accent"
          :class="{ 'opacity-40': selected && selected !== day.date }"
          :style="{ height: `${(day.kcal / ceiling) * 100}%` }"
        />
        <span class="pointer-events-none absolute inset-x-0 border-t-2 border-text/60" :style="{ bottom: `${(day.target / ceiling) * 100}%` }" />
      </button>
    </div>

    <div class="mt-1 flex justify-between gap-2 border-t border-border pt-1 text-[10px] text-muted">
      <span>{{ formatDay(days[0].date) }}</span>
      <span class="flex items-center gap-1"><span class="w-3 border-t-2 border-text/60" />target that day</span>
      <span>{{ formatDay(days[days.length - 1].date) }}</span>
    </div>
  </div>
</template>
