<script setup lang="ts">
import { ArrowRight, RotateCcw, X } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { formatDay, fromDateKey } from '../lib/date'
import { shortName, type PlanDay } from '../lib/train'

const props = defineProps<{ days: PlanDay[]; date: string; today: string }>()

const emit = defineEmits<{ select: [date: string] }>()

const DESCRIPTIONS: Record<PlanDay['status'], string> = {
  done: 'trained',
  due: 'session due',
  upcoming: 'session planned',
  missed: 'missed',
  madeUp: 'missed, made up later',
  moved: 'session moved',
  rest: 'rest day',
}

const pills = computed(() =>
  props.days.map((day) => {
    const date = fromDateKey(day.date)

    return {
      ...day,
      label: date.toLocaleDateString('en-AU', { weekday: 'short' }),
      number: date.getDate(),
      code: day.name ? shortName(day.name) : undefined,
      full: `${formatDay(day.date)}, ${day.name ? `${day.name}, ` : ''}${DESCRIPTIONS[day.status]}`,
    }
  }),
)

const strip = ref<HTMLElement>()

function centre(behavior: ScrollBehavior = 'auto') {
  const element = strip.value
  const pill = element?.querySelector<HTMLElement>('[aria-current="date"]')

  if (element && pill) element.scrollTo({ left: pill.offsetLeft - (element.clientWidth - pill.offsetWidth) / 2, behavior })
}

watch(
  () => props.date,
  async () => {
    await nextTick()
    centre('smooth')
  },
)

onMounted(centre)
</script>

<template>
  <nav ref="strip" class="no-scrollbar relative -mx-4 flex gap-1 overflow-x-auto px-4" aria-label="Choose a day">
    <button
      v-for="day in pills"
      :key="day.date"
      class="flex w-11 shrink-0 flex-col items-center gap-1 rounded-xl py-2"
      :class="[
        day.date === date ? 'bg-accent text-bg' : day.date === today ? 'bg-accent-soft text-accent' : '',
        { 'opacity-60': day.date > today && day.date !== date },
      ]"
      :aria-current="day.date === date ? 'date' : undefined"
      :aria-label="day.full"
      @click="emit('select', day.date)"
    >
      <span class="text-[10px] uppercase">{{ day.label }}</span>
      <span class="text-sm font-semibold tabular-nums">{{ day.number }}</span>

      <span class="flex h-4 items-center text-[10px] font-semibold tabular-nums">
        <span
          v-if="day.status === 'done'"
          class="rounded px-1"
          :class="day.date === date ? 'bg-bg text-accent' : 'bg-accent text-bg'"
        >
          {{ day.code }}
        </span>
        <span v-else-if="day.status === 'due'" class="rounded border border-current px-1">{{ day.code }}</span>
        <span v-else-if="day.status === 'upcoming'" class="font-normal">{{ day.code }}</span>
        <X v-else-if="day.status === 'missed'" class="size-3.5" :class="day.date === date ? '' : 'text-danger'" stroke-width="3" />
        <RotateCcw v-else-if="day.status === 'madeUp'" class="size-3" :class="day.date === date ? '' : 'text-danger'" />
        <ArrowRight v-else-if="day.status === 'moved'" class="size-3 opacity-60" />
      </span>
    </button>
  </nav>
</template>
