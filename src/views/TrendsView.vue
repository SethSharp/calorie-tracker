<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IntakeChart from '../components/IntakeChart.vue'
import MacroBreakdown from '../components/MacroBreakdown.vue'
import PhotoTrends from '../components/PhotoTrends.vue'
import VitaminTrends from '../components/VitaminTrends.vue'
import WaistTrends from '../components/WaistTrends.vue'
import WeightChart from '../components/WeightChart.vue'
import WellbeingTrends from '../components/WellbeingTrends.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useTargets } from '../composables/useTargets'
import { useToday } from '../composables/useToday'
import { useWeights } from '../composables/useWeights'
import { standardDrinks, totalAlcohol } from '../lib/alcohol'
import { dayRange, formatDay, shiftDate } from '../lib/date'
import { db, isLive, tombstone } from '../lib/db'
import { contributions } from '../lib/log'
import { ENERGY, formatAmount, MACROS, round, scaleBy, sum } from '../lib/nutrition'

const WEIGHT_RANGES = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: 'All', days: undefined },
]

const INTAKE_RANGES = [7, 30]

const TABS = [
  { key: 'body', label: 'Body' },
  { key: 'eating', label: 'Eating' },
  { key: 'feel', label: 'How you felt' },
] as const

type Tab = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()

// Kept in the URL so coming back to Trends lands on the same tab
const tab = computed<Tab>(() => TABS.find((option) => option.key === route.query.tab)?.key ?? 'body')
const selectTab = (key: Tab) => router.replace({ query: key === 'body' ? {} : { tab: key } })
const tabLabel = computed(() => TABS.find((option) => option.key === tab.value)!.label)

const today = useToday()
const { targetsOn } = useTargets()
const { weights, trend, latest } = useWeights()

const weightRange = ref<number | undefined>(30)
const visible = computed(() => {
  const days = weightRange.value

  return days ? trend.value.filter((point) => point.date >= shiftDate(today.value, -days)) : trend.value
})

// Change in the smoothed trend, not the raw scale reading, so a salty dinner doesn't count
function changeSince(days: number) {
  const then = trend.value.findLast((point) => point.date <= shiftDate(today.value, -days))

  return latest.value && then ? latest.value.trend - then.trend : undefined
}

const weightStats = computed(() => {
  const first = trend.value[0]

  return [
    { label: '7 days', change: changeSince(7) },
    { label: '30 days', change: changeSince(30) },
    { label: 'Since start', change: latest.value && first && first !== latest.value ? latest.value.trend - first.trend : undefined },
  ]
})

const signed = (kg: number) => `${kg > 0 ? '+' : ''}${kg.toFixed(1)}`

const recent = computed(() => [...trend.value].reverse().slice(0, 14))

function removeWeight(date: string) {
  const weight = weights.value.find((w) => w.date === date)

  if (weight) db.weights.update(weight.id, tombstone())
}

const intakeRange = ref(7)
const intakeStart = computed(() => shiftDate(today.value, -(intakeRange.value - 1)))

const entries = useLiveQuery(
  () => db.entries.where('date').between(intakeStart.value, today.value, true, true).filter(isLive).toArray(),
  [],
  () => [intakeStart.value, today.value],
)

const intakeDays = computed(() =>
  dayRange(intakeStart.value, today.value).map((date) => ({
    date,
    kcal: sum(entries.value.filter((entry) => entry.date === date).map((entry) => entry.macros)).kcal,
    target: targetsOn(date).kcal,
  })),
)

// Averages only count days with something logged, and leave today out until it's over: breakfast alone
// would read as a 400 kcal day
const finished = computed(() => entries.value.filter((entry) => entry.date < today.value))
const loggedDates = computed(() => [...new Set(finished.value.map((entry) => entry.date))])
const loggedDays = computed(() => loggedDates.value.length)
const average = computed(() => scaleBy(sum(finished.value.map((entry) => entry.macros)), 1 / (loggedDays.value || 1)))
// Compared like for like: the average of what each of those days was aiming for
const averageTarget = computed(() => scaleBy(sum(loggedDates.value.map((date) => targetsOn(date))), 1 / (loggedDays.value || 1)))
const eaten = computed(() => contributions(entries.value))
const drinks = computed(() => standardDrinks(totalAlcohol(entries.value)))
const drinkingDays = computed(() => new Set(entries.value.filter((entry) => entry.alcoholG).map((entry) => entry.date)).size)
</script>

<template>
  <h1 class="mb-4 text-lg font-semibold">Trends</h1>

  <div class="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-surface p-1" role="tablist" aria-label="Trends">
    <button
      v-for="option in TABS"
      :key="option.key"
      type="button"
      role="tab"
      class="rounded-lg px-2 py-2 text-sm"
      :class="tab === option.key ? 'bg-accent-soft font-medium text-accent' : 'text-muted'"
      :aria-selected="tab === option.key"
      @click="selectTab(option.key)"
    >
      {{ option.label }}
    </button>
  </div>

  <div role="tabpanel" :aria-label="tabLabel">

    <template v-if="tab === 'body'">
      <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Weight</h2>

      <section v-if="latest" class="mb-3 rounded-2xl bg-surface p-4">
        <div class="mb-3 flex items-end justify-between">
          <div>
            <div class="text-3xl font-bold tabular-nums">{{ latest.trend.toFixed(1) }}<span class="text-base font-normal text-muted"> kg</span></div>
            <div class="text-sm text-muted">smoothed trend</div>
          </div>
          <div class="flex gap-1">
            <button
              v-for="option in WEIGHT_RANGES"
              :key="option.label"
              class="rounded-md px-2 py-1 text-xs"
              :class="weightRange === option.days ? 'bg-accent-soft text-accent' : 'text-muted'"
              @click="weightRange = option.days"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <WeightChart v-if="visible.length > 1" :points="visible" />
        <p v-else class="py-6 text-center text-sm text-muted">A couple more weigh-ins and the trend appears.</p>

        <dl class="mt-3 grid grid-cols-3 gap-2 text-center">
          <div v-for="stat in weightStats" :key="stat.label" class="rounded-lg bg-bg px-1 py-2">
            <dd class="font-semibold tabular-nums">{{ stat.change === undefined ? '-' : `${signed(stat.change)} kg` }}</dd>
            <dt class="text-xs text-muted">{{ stat.label }}</dt>
          </div>
        </dl>
      </section>

      <p v-else class="mb-3 rounded-2xl bg-surface p-6 text-center text-sm text-muted">Log your weight on the Today tab and the trend starts here.</p>

      <ul v-if="recent.length" class="divide-y divide-border rounded-2xl bg-surface px-4">
        <li v-for="point in recent" :key="point.date" class="flex items-center justify-between py-2.5 text-sm">
          <span>{{ formatDay(point.date) }}</span>
          <span class="flex items-center gap-3 tabular-nums">
            {{ point.kg.toFixed(1) }} kg
            <button class="text-xs text-danger" @click="removeWeight(point.date)">Delete</button>
          </span>
        </li>
      </ul>

      <h2 class="mt-6 mb-2 text-xs font-medium tracking-wide text-muted uppercase">Waist</h2>

      <WaistTrends />

      <h2 class="mt-6 mb-2 text-xs font-medium tracking-wide text-muted uppercase">Progress photos</h2>

      <PhotoTrends />
    </template>

    <template v-else-if="tab === 'eating'">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-xs font-medium tracking-wide text-muted uppercase">Last {{ intakeRange }} days</h2>
        <div class="flex gap-1">
          <button
            v-for="days in INTAKE_RANGES"
            :key="days"
            class="rounded-md px-2 py-1 text-xs"
            :class="intakeRange === days ? 'bg-accent-soft text-accent' : 'text-muted'"
            @click="intakeRange = days"
          >
            {{ days }}d
          </button>
        </div>
      </div>

      <template v-if="entries.length">
        <section class="mb-3 rounded-2xl bg-surface p-4">
          <h3 class="mb-3 font-medium">
            Daily average
            <span v-if="loggedDays" class="text-sm font-normal text-muted">over {{ loggedDays }} full day{{ loggedDays === 1 ? '' : 's' }}, not counting today</span>
          </h3>

          <p v-if="!loggedDays" class="mb-4 text-sm text-muted">Only today is logged in this range. Averages start once a full day is in.</p>

          <dl v-else class="mb-4 grid grid-cols-4 gap-2 text-center">
            <div v-for="stat in [ENERGY, ...MACROS]" :key="stat.key">
              <dd class="font-semibold tabular-nums">{{ round(average[stat.key]) }}{{ stat.key === 'kcal' ? '' : 'g' }}</dd>
              <dt class="flex items-center justify-center gap-1 text-xs text-muted">
                <span class="size-2 rounded-full" :class="stat.colour" />{{ stat.label }}
              </dt>
              <dd class="text-[10px] tabular-nums text-muted">of {{ round(averageTarget[stat.key]) }}</dd>
            </div>
          </dl>

          <IntakeChart :key="intakeRange" :days="intakeDays" />

          <p v-if="drinks" class="mt-3 border-t border-border pt-3 text-sm">
            Alcohol: <strong class="tabular-nums">{{ formatAmount(drinks) }}</strong> standard drinks across {{ drinkingDays }} day{{ drinkingDays === 1 ? '' : 's' }}
          </p>
        </section>

        <section class="mb-3 rounded-2xl bg-surface p-4">
          <h3 class="mb-3 font-medium">Top foods by macro</h3>
          <MacroBreakdown :items="eaten" />
        </section>

        <VitaminTrends :entries="finished" :days="loggedDays" />
      </template>

      <p v-else class="rounded-2xl bg-surface p-6 text-center text-sm text-muted">Nothing logged in the last {{ intakeRange }} days.</p>
    </template>

    <WellbeingTrends v-else />
  </div>
</template>
