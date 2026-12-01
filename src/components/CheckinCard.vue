<script setup lang="ts">
import { Activity, BatteryFull, BatteryLow, BatteryMedium, ChevronDown, Feather, Flame, Frown, Meh, Smile } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { toDateKey } from '../lib/date'
import { db, isLive, type Checkin, type Level } from '../lib/db'
import { ENERGIES, formatHours, MOODS, sleepHours, SORENESS } from '../lib/wellbeing'

const SUNLIGHT_STEP_MIN = 15

const MOOD_ICONS = { 1: Frown, 2: Meh, 3: Smile }
const ENERGY_ICONS = { 1: BatteryLow, 2: BatteryMedium, 3: BatteryFull }
const SORENESS_ICONS = { 1: Feather, 2: Activity, 3: Flame }

const SCALES = [
  { key: 'mood', label: 'Mood', levels: MOODS, icons: MOOD_ICONS },
  { key: 'energy', label: 'Energy', levels: ENERGIES, icons: ENERGY_ICONS },
  { key: 'soreness', label: 'Soreness', levels: SORENESS, icons: SORENESS_ICONS },
] as const

const props = defineProps<{ date: string }>()

// One row per day, keyed by the date, so there's never a second check-in to reconcile
const id = `checkin-${props.date}`

const stored = useLiveQuery(() => db.checkins.get(id), undefined)
const checkin = computed(() => (stored.value && isLive(stored.value) ? stored.value : undefined))

// The most recent night logged before this one, offered as a one-tap repeat
const lastSleep = useLiveQuery(
  () =>
    db.checkins
      .where('date')
      .below(props.date)
      .reverse()
      .filter((row) => isLive(row) && !!sleepHours(row))
      .first(),
  undefined,
)

const slept = computed(() => (checkin.value ? sleepHours(checkin.value) : undefined))
const moodLabel = computed(() => MOODS.find((mood) => mood.level === checkin.value?.mood)?.label)
const energyLabel = computed(() => ENERGIES.find((energy) => energy.level === checkin.value?.energy)?.label)
const sorenessLabel = computed(() => SORENESS.find((soreness) => soreness.level === checkin.value?.soreness)?.label)

const summary = computed(() =>
  [
    moodLabel.value,
    energyLabel.value && `${energyLabel.value.toLowerCase()} energy`,
    sorenessLabel.value?.toLowerCase(),
    slept.value && `${formatHours(slept.value)} sleep`,
    checkin.value?.sunlightMin && `${checkin.value.sunlightMin} min sun`,
  ]
    .filter(Boolean)
    .join(' · '),
)

// Open on today until mood, energy and sleep are in. After that it stays out of the way
const toggled = ref<boolean>()
const open = computed(() => toggled.value ?? (props.date === toDateKey() && !(moodLabel.value && energyLabel.value && slept.value)))

function save(patch: Partial<Checkin>) {
  // Stay open while it's being filled in
  toggled.value ??= true

  // Read inside the transaction: two quick taps must not both build on the same stale copy
  return db.transaction('rw', db.checkins, async () => {
    const current = await db.checkins.get(id)
    const next: Checkin = { ...(current && isLive(current) ? current : { id, date: props.date }), ...patch, id, updatedAt: Date.now() }

    delete next.deletedAt
    // Once edited by hand it's a real check-in, and "Remove sample" must leave it alone
    delete next.sample

    await db.checkins.put(next)
  })
}

// Tapping the chosen level again clears it
const pick = (key: 'mood' | 'energy' | 'soreness', level: Level) => save({ [key]: checkin.value?.[key] === level ? undefined : level })

const time = (event: Event) => (event.target as HTMLInputElement).value || undefined

function setSunlight(minutes: number) {
  save({ sunlightMin: minutes > 0 ? Math.round(minutes) : undefined })
}
</script>

<template>
  <section class="rounded-2xl bg-surface">
    <button class="flex w-full items-center justify-between gap-3 p-4 text-left" :aria-expanded="open" @click="toggled = !open">
      <span class="min-w-0">
        <span class="block font-medium">Check-in</span>
        <span class="block truncate text-sm text-muted">{{ summary || 'Mood, energy, soreness, sleep and sunlight' }}</span>
      </span>
      <ChevronDown class="size-5 shrink-0 text-muted transition-transform" :class="{ 'rotate-180': open }" />
    </button>

    <div v-if="open" class="grid gap-4 px-4 pb-4">
      <div v-for="scale in SCALES" :key="scale.key" class="grid gap-1 text-sm">
        <span class="text-muted">{{ scale.label }}</span>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="option in scale.levels"
            :key="option.level"
            class="flex flex-col items-center gap-1 rounded-lg border py-2"
            :class="checkin?.[scale.key] === option.level ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
            :aria-pressed="checkin?.[scale.key] === option.level"
            @click="pick(scale.key, option.level)"
          >
            <component :is="scale.icons[option.level]" class="size-5" />
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="grid gap-1 text-sm">
        <span class="flex items-baseline justify-between text-muted">
          Sleep last night
          <strong v-if="slept" class="font-semibold text-text tabular-nums">{{ formatHours(slept) }}</strong>
        </span>
        <div class="grid grid-cols-2 gap-3">
          <label class="grid min-w-0 gap-1">
            <span class="text-xs text-muted">Fell asleep</span>
            <input type="time" :value="checkin?.sleepFrom" @change="save({ sleepFrom: time($event) })" />
          </label>
          <label class="grid min-w-0 gap-1">
            <span class="text-xs text-muted">Woke up</span>
            <input type="time" :value="checkin?.sleepTo" @change="save({ sleepTo: time($event) })" />
          </label>
        </div>
        <button
          v-if="!slept && lastSleep"
          class="rounded-lg border border-border py-2 text-accent"
          @click="save({ sleepFrom: lastSleep.sleepFrom, sleepTo: lastSleep.sleepTo })"
        >
          Same as last time: {{ lastSleep.sleepFrom }} to {{ lastSleep.sleepTo }}
        </button>
      </div>

      <div class="grid gap-1 text-sm">
        <span class="text-muted">Time in sunlight (minutes)</span>
        <div class="flex gap-2">
          <input
            type="number"
            inputmode="numeric"
            min="0"
            step="any"
            placeholder="0"
            :value="checkin?.sunlightMin"
            aria-label="Minutes in sunlight"
            @change="setSunlight(Number(($event.target as HTMLInputElement).value))"
          />
          <button class="shrink-0 rounded-lg border border-border px-3" @click="setSunlight((checkin?.sunlightMin ?? 0) + SUNLIGHT_STEP_MIN)">
            +{{ SUNLIGHT_STEP_MIN }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
