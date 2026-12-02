<script setup lang="ts">
import { computed } from 'vue'
import { fromDateKey } from '../lib/date'

// One point per session: the top set's weight, or its reps for bodyweight work. Also draws any other
// dated measurement, with `label` saying what it is
const props = withDefaults(defineProps<{ points: { date: string; value: number }[]; unit: string; label?: string }>(), {
  label: 'Top set per session',
})

const WIDTH = 320
const HEIGHT = 140
const PAD = 8

const chart = computed(() => {
  const times = props.points.map((point) => fromDateKey(point.date).getTime())
  const values = props.points.map((point) => point.value)

  const [minT, maxT] = [Math.min(...times), Math.max(...times)]
  const [low, high] = [Math.min(...values), Math.max(...values)]
  // A flat run of sessions sits mid-height instead of dividing by zero
  const [minV, maxV] = low === high ? [low - 1, high + 1] : [low, high]

  const x = (t: number) => PAD + ((t - minT) / (maxT - minT || 1)) * (WIDTH - PAD * 2)
  const y = (v: number) => PAD + (1 - (v - minV) / (maxV - minV)) * (HEIGHT - PAD * 2)

  const dots = props.points.map((point, i) => ({ cx: x(times[i]), cy: y(point.value) }))

  return { dots, line: dots.map((dot) => `${dot.cx},${dot.cy}`).join(' '), low, high }
})
</script>

<template>
  <div class="relative">
    <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" class="w-full" role="img" :aria-label="`${label}, from ${chart.low} to ${chart.high} ${unit}`">
      <polyline :points="chart.line" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="stroke-accent" />
      <circle v-for="(dot, i) in chart.dots" :key="i" v-bind="dot" r="3" class="fill-accent" />
    </svg>
    <span class="absolute top-0 left-0 text-[10px] tabular-nums text-muted">{{ chart.high }} {{ unit }}</span>
    <span v-if="chart.low !== chart.high" class="absolute bottom-0 left-0 text-[10px] tabular-nums text-muted">{{ chart.low }} {{ unit }}</span>
  </div>
</template>
