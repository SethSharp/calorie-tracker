<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSettings } from '../composables/useSettings'
import { useWeights } from '../composables/useWeights'
import { db, SETTINGS_ID } from '../lib/db'
import { ACTIVITY_LEVELS, calculateCalories, type Profile } from '../lib/targets'

const RATES = [0.25, 0.5, 0.75]

const GOALS = [
  { maintain: true, label: 'Maintain' },
  { maintain: false, label: 'Reach a goal weight' },
]

const settings = useSettings()
const { latest } = useWeights()

const weightKg = ref<number>()
const profile = ref<Profile>({ sex: 'male', birthYear: 1995, heightCm: 178, activity: 1.375, maintain: true, goalKg: 0, rateKg: 0.25 })

// Prefill from the stored profile and the weight trend once Dexie has loaded them
watch(
  [settings, latest],
  ([value, point]) => {
    // Profiles saved before the maintain option were all working towards a goal weight
    if (value.profile) profile.value = { maintain: false, ...value.profile }
    if (point && !weightKg.value) weightKg.value = Math.round(point.trend * 10) / 10
    if (!profile.value.goalKg && weightKg.value) profile.value.goalKg = weightKg.value
  },
  { immediate: true },
)

const result = computed(() => (weightKg.value && (profile.value.maintain || profile.value.goalKg) ? calculateCalories(profile.value, weightKg.value) : undefined))

const summary = computed(() => {
  if (!result.value) return ''

  const { direction, maintenance, weeks } = result.value
  const verb = direction > 0 ? 'Gain' : 'Lose'

  return direction
    ? `${verb} ${profile.value.rateKg} kg a week, about ${weeks} weeks to goal. Maintenance is roughly ${maintenance} kcal.`
    : `Holds your weight where it is. Raise or lower it if the trend drifts over a few weeks.`
})

const applied = ref(false)

// Only the calories change. The macro split above carries on as it's set
async function apply() {
  await db.settings.put({
    ...settings.value,
    id: SETTINGS_ID,
    targets: { ...settings.value.targets, kcal: result.value!.kcal },
    profile: { ...profile.value },
    updatedAt: Date.now(),
  })
  applied.value = true
  setTimeout(() => (applied.value = false), 2000)
}
</script>

<template>
  <section class="grid gap-3 rounded-2xl bg-surface p-4">
    <div>
      <h2 class="font-medium">Not sure about calories?</h2>
      <p class="text-sm text-muted">A starting estimate from your size and activity. Adjust once a few weeks of weight trend show what's really happening.</p>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="sex in ['male', 'female'] as const"
        :key="sex"
        type="button"
        class="rounded-lg border py-2 text-sm capitalize"
        :class="profile.sex === sex ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
        @click="profile.sex = sex"
      >
        {{ sex }}
      </button>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="goal in GOALS"
        :key="goal.label"
        type="button"
        class="rounded-lg border py-2 text-sm"
        :class="!!profile.maintain === goal.maintain ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
        :aria-pressed="!!profile.maintain === goal.maintain"
        @click="profile.maintain = goal.maintain"
      >
        {{ goal.label }}
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Birth year</span>
        <input v-model.number="profile.birthYear" type="number" inputmode="numeric" />
      </label>
      <label class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Height (cm)</span>
        <input v-model.number="profile.heightCm" type="number" inputmode="decimal" step="any" />
      </label>
      <label class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Current weight (kg)</span>
        <input v-model.number="weightKg" type="number" inputmode="decimal" step="any" />
      </label>
      <label v-if="!profile.maintain" class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Goal weight (kg)</span>
        <input v-model.number="profile.goalKg" type="number" inputmode="decimal" step="any" />
      </label>
    </div>

    <div class="grid gap-1 text-sm">
      <span class="text-muted">Activity</span>
      <div class="grid gap-1.5">
        <button
          v-for="level in ACTIVITY_LEVELS"
          :key="level.factor"
          type="button"
          class="flex items-baseline justify-between rounded-lg border px-3 py-2 text-left"
          :class="profile.activity === level.factor ? 'border-accent bg-accent-soft' : 'border-border'"
          @click="profile.activity = level.factor"
        >
          <span :class="{ 'text-accent': profile.activity === level.factor }">{{ level.label }}</span>
          <span class="text-xs text-muted">{{ level.hint }}</span>
        </button>
      </div>
    </div>

    <div v-if="result?.direction" class="grid gap-1 text-sm">
      <span class="text-muted">Rate (kg per week)</span>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="rate in RATES"
          :key="rate"
          type="button"
          class="rounded-lg border py-2"
          :class="profile.rateKg === rate ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
          @click="profile.rateKg = rate"
        >
          {{ rate }}
        </button>
      </div>
      <span v-if="result.direction > 0" class="text-xs text-muted">0.25 keeps a gain mostly lean.</span>
    </div>

    <template v-if="result">
      <div class="rounded-lg bg-bg p-3 text-center tabular-nums">
        <span class="text-xl font-semibold">{{ result.kcal }}</span> <span class="text-sm text-muted">kcal a day</span>
      </div>
      <p class="text-sm text-muted">{{ summary }}</p>
      <button type="button" class="rounded-lg bg-accent py-2.5 font-medium text-bg" @click="apply">
        {{ applied ? 'Applied' : 'Use these calories' }}
      </button>
    </template>
  </section>
</template>
