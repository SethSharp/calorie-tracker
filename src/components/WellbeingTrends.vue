<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useToday } from '../composables/useToday'
import { standardDrinks } from '../lib/alcohol'
import { dayRange, formatDay, shiftDate } from '../lib/date'
import { db, isLive, type Level } from '../lib/db'
import { sum } from '../lib/nutrition'
import { analyse, formatHours, MIN_DAYS, OUTCOMES, sleepHours, type DayFacts, type Outcome } from '../lib/wellbeing'

const CHART_DAYS = 30
// Lighter is lower. One hue, so it reads as "how much", not as three different things
const LEVEL_SHADES: Record<Level, string> = { 1: 'bg-accent/25', 2: 'bg-accent/60', 3: 'bg-accent' }

const today = useToday()

// Everything is compared across the whole history: patterns need as many days as they can get
const logged = useLiveQuery(async (): Promise<DayFacts[]> => {
  const [checkins, entries, water, weights] = await Promise.all([
    db.checkins.filter(isLive).toArray(),
    db.entries.filter(isLive).toArray(),
    db.water.filter(isLive).toArray(),
    db.weights.filter(isLive).toArray(),
  ])

  const eaten = new Map<string, ReturnType<typeof sum>>()
  for (const entry of entries) eaten.set(entry.date, sum([eaten.get(entry.date) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 }, entry.macros]))

  // Any day with food logged counts, at zero if there were no drinks: a dry day is data too
  const alcohol = new Map<string, number>()
  for (const entry of entries) alcohol.set(entry.date, (alcohol.get(entry.date) ?? 0) + standardDrinks(entry.alcoholG ?? 0))

  const drunk = new Map<string, number>()
  for (const glass of water) drunk.set(glass.date, (drunk.get(glass.date) ?? 0) + glass.ml)

  const weighed = new Map(weights.map((weight) => [weight.date, weight.kg]))

  return checkins
    .map((checkin) => ({
      date: checkin.date,
      mood: checkin.mood,
      energy: checkin.energy,
      soreness: checkin.soreness,
      sleep: sleepHours(checkin),
      sunlight: checkin.sunlightMin,
      // Once water is being tracked at all, a day with food and no glasses is a dry day, not a gap.
      // Counting only the days it was logged would flatter it
      water: drunk.get(checkin.date) ?? (drunk.size && eaten.has(checkin.date) ? 0 : undefined),
      alcohol: alcohol.get(checkin.date),
      alcoholBefore: alcohol.get(shiftDate(checkin.date, -1)),
      kcal: eaten.get(checkin.date)?.kcal,
      kcalBefore: eaten.get(shiftDate(checkin.date, -1))?.kcal,
      protein: eaten.get(checkin.date)?.protein,
      carbs: eaten.get(checkin.date)?.carbs,
      weight: weighed.get(checkin.date),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}, [])

// Today isn't over, so what's been eaten and drunk so far would count as a small day. How it feels and
// last night's sleep are already known, so those stay
const facts = computed(() =>
  logged.value.map((day) =>
    day.date === today.value ? { ...day, water: undefined, alcohol: undefined, kcal: undefined, protein: undefined, carbs: undefined } : day,
  ),
)

const outcomeKey = ref<Outcome>('energy')
const outcome = computed(() => OUTCOMES.find((option) => option.key === outcomeKey.value)!)
const rated = computed(() => facts.value.filter((day) => day[outcomeKey.value] !== undefined).length)

// Clearest links first, then the ones still waiting on data
const factors = computed(() =>
  analyse(facts.value, outcomeKey.value).sort((a, b) => Number(!!b.strength) - Number(!!a.strength) || Math.abs(b.r ?? 0) - Math.abs(a.r ?? 0)),
)

function finding(factor: (typeof factors.value)[number]) {
  if (factor.days < MIN_DAYS) {
    const missing = MIN_DAYS - factor.days

    return `Needs ${missing} more day${missing === 1 ? '' : 's'} with both logged.`
  }

  if (factor.r === undefined || !factor.strength) return 'No clear link so far.'

  return `${outcome.value.rising} tends to come on days with ${factor.r > 0 ? factor.more : factor.less}.`
}

const format = (value: number | undefined, digits: number) => (value === undefined ? '-' : value.toFixed(digits))

// The chart shows the day as it stands, today included
const byDate = computed(() => new Map(logged.value.map((day) => [day.date, day])))
const chartDays = computed(() => dayRange(shiftDate(today.value, -(CHART_DAYS - 1)), today.value).map((date) => byDate.value.get(date) ?? { date }))
const mostSleep = computed(() => Math.max(1, ...chartDays.value.map((day) => day.sleep ?? 0)))
const mostWater = computed(() => Math.max(1, ...chartDays.value.map((day) => day.water ?? 0)))
const mostAlcohol = computed(() => Math.max(1, ...chartDays.value.map((day) => day.alcohol ?? 0)))

const selected = ref<string>()
const picked = computed(() => chartDays.value.find((day) => day.date === selected.value))

const label = (key: Outcome, level?: Level) => OUTCOMES.find((option) => option.key === key)!.levels.find((option) => option.level === level)?.label

const pickedSummary = computed(() => {
  const day = picked.value

  if (!day) return ''

  const parts = [
    label('mood', day.mood),
    day.energy && `${label('energy', day.energy)!.toLowerCase()} energy`,
    label('soreness', day.soreness)?.toLowerCase(),
    day.sleep && `${formatHours(day.sleep)} sleep`,
    day.water && `${(day.water / 1000).toFixed(1)} L water`,
    day.alcohol && `${day.alcohol.toFixed(1)} standard drinks`,
  ].filter(Boolean)

  return parts.length ? parts.join(', ') : 'nothing logged'
})
</script>

<template>
  <p v-if="!facts.length" class="rounded-2xl bg-surface p-6 text-center text-sm text-muted">
    Fill in the check-in on the Today tab for a few days and this shows what your good days have in common.
  </p>

  <template v-else>
    <section class="mb-3 rounded-2xl bg-surface p-4">
      <h3 class="mb-1 font-medium">Last {{ CHART_DAYS }} days</h3>
      <p class="mb-3 h-5 truncate text-sm" aria-live="polite">
        <template v-if="picked">{{ formatDay(picked.date) }}: <strong>{{ pickedSummary }}</strong></template>
        <span v-else class="text-muted">Tap a day for the detail</span>
      </p>

      <div class="flex gap-2">
        <div class="flex w-14 shrink-0 flex-col gap-1 text-[10px] text-muted">
          <span class="flex h-4 items-center">Mood</span>
          <span class="flex h-4 items-center">Energy</span>
          <span class="flex h-4 items-center">Soreness</span>
          <span class="flex h-10 items-end">Sleep</span>
          <span class="flex h-10 items-end">Water</span>
          <span class="flex h-10 items-end">Alcohol</span>
        </div>

        <div class="flex min-w-0 flex-1" role="img" aria-label="Mood, energy, soreness, sleep, water and alcohol per day">
          <button
            v-for="day in chartDays"
            :key="day.date"
            class="flex flex-1 flex-col gap-1 px-px"
            :class="{ 'opacity-40': selected && selected !== day.date }"
            :aria-label="formatDay(day.date)"
            @click="selected = day.date"
            @mouseenter="selected = day.date"
          >
            <span v-for="key in ['mood', 'energy', 'soreness'] as const" :key class="h-4 w-full rounded-sm" :class="day[key] ? LEVEL_SHADES[day[key]] : 'bg-border/60'" />
            <span class="flex h-10 w-full items-end">
              <span class="w-full rounded-t bg-muted" :style="{ height: `${((day.sleep ?? 0) / mostSleep) * 100}%` }" />
            </span>
            <span class="flex h-10 w-full items-end">
              <span class="w-full rounded-t bg-water" :style="{ height: `${((day.water ?? 0) / mostWater) * 100}%` }" />
            </span>
            <span class="flex h-10 w-full items-end">
              <span class="w-full rounded-t bg-text/70" :style="{ height: `${((day.alcohol ?? 0) / mostAlcohol) * 100}%` }" />
            </span>
          </button>
        </div>
      </div>

      <div class="mt-1 flex justify-between gap-2 border-t border-border pt-1 pl-16 text-[10px] text-muted">
        <span>{{ formatDay(chartDays[0].date) }}</span>
        <span class="flex items-center gap-1">
          low <span v-for="shade in LEVEL_SHADES" :key="shade" class="size-2 rounded-sm" :class="shade" /> high
        </span>
        <span>Today</span>
      </div>
    </section>

    <section class="rounded-2xl bg-surface p-4">
      <h3 class="font-medium">What goes with it</h3>
      <p class="mb-3 text-xs text-muted">
        Across {{ rated }} day{{ rated === 1 ? '' : 's' }} with {{ outcome.label.toLowerCase() }} logged. Patterns, not proof: two things moving
        together doesn't say which causes which.
      </p>

      <div class="mb-3 grid grid-cols-3 gap-2" role="tablist">
        <button
          v-for="option in OUTCOMES"
          :key="option.key"
          role="tab"
          class="rounded-lg border py-1.5 text-sm"
          :class="outcomeKey === option.key ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
          :aria-selected="outcomeKey === option.key"
          @click="outcomeKey = option.key"
        >
          {{ option.label }}
        </button>
      </div>

      <ul class="divide-y divide-border">
        <li v-for="factor in factors" :key="factor.key" class="py-3">
          <div class="mb-1.5 flex items-baseline justify-between gap-3">
            <span class="font-medium">{{ factor.label }}</span>
            <span v-if="factor.strength" class="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{{ factor.strength }} link</span>
          </div>

          <dl class="mb-1.5 grid grid-cols-3 gap-2 text-center">
            <div v-for="(level, index) in outcome.levels" :key="level.level" class="rounded-lg bg-bg px-1 py-1.5">
              <dd class="text-sm font-semibold tabular-nums">
                {{ format(factor.averages[index], factor.digits) }}<span v-if="factor.averages[index] !== undefined" class="text-xs font-normal text-muted"> {{ factor.unit }}</span>
              </dd>
              <dt class="text-[10px] text-muted">{{ level.label }}</dt>
            </div>
          </dl>

          <p class="text-sm text-muted">{{ finding(factor) }}</p>
        </li>
      </ul>
    </section>
  </template>
</template>
