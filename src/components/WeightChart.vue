<script setup lang="ts">
import { computed } from 'vue'
import { fromDateKey } from '../lib/date'
import type { TrendPoint } from '../lib/trend'

const props = defineProps<{ points: TrendPoint[] }>()

const WIDTH = 320
const HEIGHT = 160
const PAD = 8

const chart = computed(() => {
  const times = props.points.map((point) => fromDateKey(point.date).getTime())
  const values = props.points.flatMap((point) => [point.kg, point.trend])

  const [minT, maxT] = [Math.min(...times), Math.max(...times)]
  const [minV, maxV] = [Math.min(...values) - 0.5, Math.max(...values) + 0.5]

  const x = (t: number) => PAD + ((t - minT) / (maxT - minT || 1)) * (WIDTH - PAD * 2)
  const y = (v: number) => PAD + (1 - (v - minV) / (maxV - minV)) * (HEIGHT - PAD * 2)

  return {
    raw: props.points.map((point, i) => ({ cx: x(times[i]), cy: y(point.kg) })),
    trend: props.points.map((point, i) => `${x(times[i])},${y(point.trend)}`).join(' '),
    max: maxV - 0.5,
    min: minV + 0.5,
  }
})
</script>

<template>
  <div class="relative">
    <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" class="w-full" role="img" aria-label="Weight trend">
      <circle v-for="(dot, i) in chart.raw" :key="i" v-bind="dot" r="2.5" class="fill-muted opacity-40" />
      <polyline :points="chart.trend" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="stroke-accent" />
    </svg>
    <span class="absolute top-0 left-0 text-[10px] tabular-nums text-muted">{{ chart.max.toFixed(1) }}</span>
    <span class="absolute bottom-0 left-0 text-[10px] tabular-nums text-muted">{{ chart.min.toFixed(1) }}</span>
  </div>
</template>
