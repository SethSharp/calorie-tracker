<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useTargets } from '../composables/useTargets'
import { useToday } from '../composables/useToday'
import { dayRange, fromDateKey, shiftDate } from '../lib/date'
import { db, isLive } from '../lib/db'

const PAGE_DAYS = 30
const FUTURE_DAYS = 7
const LOAD_THRESHOLD_PX = 240

const props = defineProps<{ date: string }>()

const emit = defineEmits<{ select: [date: string] }>()

const { targetsOn } = useTargets()

const today = useToday()
const end = computed(() => shiftDate(today.value, FUTURE_DAYS))
const start = ref(shiftDate(today.value, -PAGE_DAYS))

const days = computed(() =>
  dayRange(start.value, end.value).map((key) => {
    const day = fromDateKey(key)

    return {
      key,
      number: day.getDate(),
      // The 1st carries the month so the strip stays readable while scrolling back
      label: day.toLocaleDateString('en-AU', day.getDate() === 1 ? { month: 'short' } : { weekday: 'short' }),
      full: day.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }),
    }
  }),
)

const kcalByDay = useLiveQuery(
  async () => {
    const entries = await db.entries.where('date').between(start.value, end.value, true, true).filter(isLive).toArray()
    const totals = new Map<string, number>()

    for (const entry of entries) totals.set(entry.date, (totals.get(entry.date) ?? 0) + entry.macros.kcal)

    return totals
  },
  new Map<string, number>(),
  () => [start.value, end.value],
)

function progress(key: string) {
  const kcal = kcalByDay.value.get(key)

  return kcal ? Math.min(100, (kcal / (targetsOn(key).kcal || 1)) * 100) : 0
}

const strip = ref<HTMLElement>()
let loading = false

// Scrolling back towards the oldest loaded day pulls in another page, holding the view still
async function loadEarlier() {
  const element = strip.value

  if (!element || loading || element.scrollLeft > LOAD_THRESHOLD_PX) return

  loading = true
  const widthBefore = element.scrollWidth
  start.value = shiftDate(start.value, -PAGE_DAYS)

  await nextTick()
  element.scrollLeft += element.scrollWidth - widthBefore
  loading = false
}

function centre(behavior: ScrollBehavior = 'auto') {
  const element = strip.value
  const pill = element?.querySelector<HTMLElement>('[aria-current="date"]')

  if (element && pill) element.scrollTo({ left: pill.offsetLeft - (element.clientWidth - pill.offsetWidth) / 2, behavior })
}

watch(
  () => props.date,
  async (date) => {
    // A link to a day older than what's loaded still needs its pill
    if (date < start.value) start.value = shiftDate(date, -PAGE_DAYS)

    await nextTick()
    centre('smooth')
  },
  { immediate: true },
)

onMounted(centre)
</script>

<template>
  <nav ref="strip" class="no-scrollbar relative -mx-4 flex gap-1 overflow-x-auto px-4" aria-label="Choose a day" @scroll.passive="loadEarlier">
    <button
      v-for="day in days"
      :key="day.key"
      class="flex w-11 shrink-0 flex-col items-center gap-1 rounded-xl py-2"
      :class="[
        day.key === date ? 'bg-accent text-bg' : day.key === today ? 'bg-accent-soft text-accent' : '',
        { 'opacity-60': day.key > today && day.key !== date },
      ]"
      :aria-current="day.key === date ? 'date' : undefined"
      :aria-label="day.full"
      @click="emit('select', day.key)"
    >
      <span class="text-[10px] uppercase">{{ day.label }}</span>
      <span class="text-sm font-semibold tabular-nums">{{ day.number }}</span>
      <span class="h-1 w-5 overflow-hidden rounded-full" :class="day.key === date ? 'bg-bg/30' : 'bg-border'">
        <span class="block h-full rounded-full" :class="day.key === date ? 'bg-bg' : 'bg-accent'" :style="{ width: `${progress(day.key)}%` }" />
      </span>
    </button>
  </nav>
</template>
