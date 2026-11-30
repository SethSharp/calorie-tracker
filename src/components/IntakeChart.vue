<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDay } from '../lib/date'
import { round } from '../lib/nutrition'

const props = defineProps<{ days: { date: string; kcal: number }[]; target: number }>()

const selected = ref<string>()

const ceiling = computed(() => Math.max(props.target, ...props.days.map((day) => day.kcal)) * 1.08 || 1)
const picked = computed(() => props.days.find((day) => day.date === selected.value))
</script>

<template>
  <div>
    <p class="mb-2 h-5 text-sm tabular-nums" aria-live="polite">
      <template v-if="picked">
        {{ formatDay(picked.date) }}: <strong>{{ picked.kcal ? `${round(picked.kcal)} kcal` : 'nothing logged' }}</strong>
      </template>
      <span v-else class="text-muted">Tap a bar for the day</span>
    </p>

    <div class="relative flex h-32 items-end" role="img" :aria-label="`Calories per day against a ${target} kcal target`">
      <div class="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted" :style="{ bottom: `${(target / ceiling) * 100}%` }">
        <span class="absolute right-0 bottom-0.5 text-[10px] tabular-nums text-muted">target {{ target }}</span>
      </div>

      <button
        v-for="day in days"
        :key="day.date"
        class="flex h-full flex-1 items-end justify-center px-px"
        :aria-label="`${formatDay(day.date)}: ${round(day.kcal)} kcal`"
        @click="selected = day.date"
        @mouseenter="selected = day.date"
      >
        <span
          class="w-full max-w-3 rounded-t bg-accent"
          :class="{ 'opacity-40': selected && selected !== day.date }"
          :style="{ height: `${(day.kcal / ceiling) * 100}%` }"
        />
      </button>
    </div>

    <div class="mt-1 flex justify-between border-t border-border pt-1 text-[10px] text-muted">
      <span>{{ formatDay(days[0].date) }}</span>
      <span>{{ formatDay(days[days.length - 1].date) }}</span>
    </div>
  </div>
</template>
