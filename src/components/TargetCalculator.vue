<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useSettings } from '../composables/useSettings'
import { db, isLive, SETTINGS_ID } from '../lib/db'
import { ACTIVITY_LEVELS, calculateTargets, type Profile } from '../lib/targets'
import { weightTrend } from '../lib/trend'

const RATES = [0.25, 0.5, 0.75]

const settings = useSettings()
const weights = useLiveQuery(() => db.weights.filter(isLive).toArray(), [])
const latestTrend = computed(() => weightTrend(weights.value).at(-1)?.trend)

const weightKg = ref<number>()
const profile = ref<Profile>({ sex: 'male', birthYear: 1995, heightCm: 178, activity: 1.375, goalKg: 0, rateKg: 0.25 })

// Prefill from the stored profile and the weight trend once Dexie has loaded them
watch(
  [settings, latestTrend],
  ([value, trend]) => {
    if (value.profile) profile.value = { ...value.profile }
    if (trend && !weightKg.value) weightKg.value = Math.round(trend * 10) / 10
    if (!profile.value.goalKg && weightKg.value) profile.value.goalKg = weightKg.value
  },
  { immediate: true },
)

const result = computed(() => (weightKg.value && profile.value.goalKg ? calculateTargets(profile.value, weightKg.value) : undefined))

const summary = computed(() => {
  if (!result.value) return ''

  const { direction, maintenance, weeks } = result.value
  const verb = direction > 0 ? 'Gain' : 'Lose'

  return direction
    ? `${verb} ${profile.value.rateKg} kg a week, about ${weeks} weeks to goal. Maintenance is roughly ${maintenance} kcal.`
    : `Maintain. Maintenance is roughly ${maintenance} kcal.`
})

const applied = ref(false)

async function apply() {
  await db.settings.put({ ...settings.value, id: SETTINGS_ID, targets: result.value!.targets, profile: { ...profile.value }, updatedAt: Date.now() })
  applied.value = true
  setTimeout(() => (applied.value = false), 2000)
}
</script>

<template>
  <section class="grid gap-3 rounded-2xl bg-surface p-4">
    <div>
      <h2 class="font-medium">Calculate targets</h2>
      <p class="text-sm text-muted">A starting estimate. Adjust once a few weeks of weight trend show what's really happening.</p>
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
      <label class="grid min-w-0 gap-1 text-sm">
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
      <div class="grid grid-cols-4 gap-2 rounded-lg bg-bg p-3 text-center text-sm tabular-nums">
        <div><div class="font-semibold">{{ result.targets.kcal }}</div><div class="text-xs text-muted">kcal</div></div>
        <div><div class="font-semibold">{{ result.targets.protein }}g</div><div class="text-xs text-protein">protein</div></div>
        <div><div class="font-semibold">{{ result.targets.carbs }}g</div><div class="text-xs text-carbs">carbs</div></div>
        <div><div class="font-semibold">{{ result.targets.fat }}g</div><div class="text-xs text-fat">fat</div></div>
      </div>
      <p class="text-sm text-muted">{{ summary }}</p>
      <button type="button" class="rounded-lg bg-accent py-2.5 font-medium text-bg" @click="apply">
        {{ applied ? 'Applied' : 'Use these targets' }}
      </button>
    </template>
  </section>
</template>
