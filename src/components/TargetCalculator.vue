<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSettings } from '../composables/useSettings'
import { useWeights } from '../composables/useWeights'
import { toDateKey } from '../lib/date'
import { MACROS } from '../lib/nutrition'
import { saveSettings } from '../lib/settings'
import { ACTIVITY_LEVELS, calculateCalories, PROTEIN_G_PER_KG, splitMacros, type Profile } from '../lib/targets'

const RATES = [0.25, 0.5, 0.75]

const GOALS = [
  { maintain: true, label: 'Maintain' },
  { maintain: false, label: 'Reach a goal weight' },
]

const settings = useSettings()
const { weightOn } = useWeights()

const profile = ref<Profile>({ sex: 'male', birthYear: 1995, heightCm: 178, activity: 1.375, maintain: true, goalKg: 0, rateKg: 0.25 })
const highProtein = ref(false)
const typedWeight = ref<number>()

// Weigh-ins are the one place weight lives. The typed figure only stands in until there is one
const measuredWeight = computed(() => weightOn(toDateKey()))
const weightKg = computed(() => measuredWeight.value ?? typedWeight.value)

// Settings load async from Dexie; fill the form once they land
watch(
  settings,
  (value) => {
    // Profiles saved before the maintain option were all working towards a goal weight
    if (value.profile) profile.value = { maintain: false, ...value.profile }

    highProtein.value = !!value.highProtein
    typedWeight.value ??= value.profile?.weightKg
  },
  { immediate: true },
)

// A goal weight starts from where you are now
watch(weightKg, (kg) => kg && !profile.value.goalKg && (profile.value.goalKg = kg), { immediate: true })

const result = computed(() =>
  weightKg.value && (profile.value.maintain || profile.value.goalKg) ? calculateCalories(profile.value, weightKg.value) : undefined,
)

const macros = computed(() => result.value && splitMacros(result.value.kcal, weightKg.value, highProtein.value))

const summary = computed(() => {
  if (!result.value) return ''

  const { direction, maintenance, weeks } = result.value
  const verb = direction > 0 ? 'Gain' : 'Lose'

  return direction
    ? `${verb} ${profile.value.rateKg} kg a week, about ${weeks} weeks to goal. Maintenance is roughly ${maintenance} kcal.`
    : 'Holds your weight where it is.'
})

const automatic = computed(() => !!settings.value.autoCalories && settings.value.split !== 'manual')
const saved = ref(false)

async function save() {
  await saveSettings({
    ...settings.value,
    autoCalories: true,
    split: 'auto',
    highProtein: highProtein.value,
    profile: { ...profile.value, weightKg: weightKg.value },
  })
  saved.value = true
  setTimeout(() => (saved.value = false), 2000)
}
</script>

<template>
  <form class="grid gap-3 rounded-2xl bg-surface p-4" @submit.prevent="save">
    <div>
      <h2 class="font-medium">Enter details for automatically calculated macros</h2>
      <p class="text-sm text-muted">
        Calories and macros are worked out from these and your weight, and follow your weigh-ins from then on.
      </p>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="sex in ['male', 'female'] as const"
        :key="sex"
        type="button"
        class="rounded-lg border py-2 text-sm capitalize"
        :class="profile.sex === sex ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
        :aria-pressed="profile.sex === sex"
        @click="profile.sex = sex"
      >
        {{ sex }}
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Birth year</span>
        <input v-model.number="profile.birthYear" type="number" inputmode="numeric" required />
      </label>
      <label class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">Height (cm)</span>
        <input v-model.number="profile.heightCm" type="number" inputmode="decimal" step="any" required />
      </label>
    </div>

    <p v-if="measuredWeight" class="rounded-lg bg-bg px-3 py-2 text-sm">
      Weight: <strong class="tabular-nums">{{ measuredWeight.toFixed(1) }} kg</strong>
      <span class="block text-xs text-muted">The average of your last week of weigh-ins. Log your weight on the Today tab to keep it current.</span>
    </p>
    <label v-else class="grid gap-1 text-sm">
      <span class="text-muted">Current weight (kg)</span>
      <input v-model.number="typedWeight" type="number" inputmode="decimal" step="any" required />
      <span class="text-xs text-muted">Used until your first weigh-in on the Today tab, which takes over from there.</span>
    </label>

    <div class="grid gap-1 text-sm">
      <span class="text-muted">Goal</span>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="goal in GOALS"
          :key="goal.label"
          type="button"
          class="rounded-lg border py-2"
          :class="!!profile.maintain === goal.maintain ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
          :aria-pressed="!!profile.maintain === goal.maintain"
          @click="profile.maintain = goal.maintain"
        >
          {{ goal.label }}
        </button>
      </div>
    </div>

    <template v-if="!profile.maintain">
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Goal weight (kg)</span>
        <input v-model.number="profile.goalKg" type="number" inputmode="decimal" step="any" required />
      </label>

      <div class="grid gap-1 text-sm">
        <span class="text-muted">Rate (kg per week)</span>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="rate in RATES"
            :key="rate"
            type="button"
            class="rounded-lg border py-2"
            :class="profile.rateKg === rate ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
            :aria-pressed="profile.rateKg === rate"
            @click="profile.rateKg = rate"
          >
            {{ rate }}
          </button>
        </div>
        <span v-if="result && result.direction > 0" class="text-xs text-muted">0.25 keeps a gain mostly lean.</span>
      </div>
    </template>

    <div class="grid gap-1 text-sm">
      <span class="text-muted">Activity</span>
      <div class="grid gap-1.5">
        <button
          v-for="level in ACTIVITY_LEVELS"
          :key="level.factor"
          type="button"
          class="flex items-baseline justify-between rounded-lg border px-3 py-2 text-left"
          :class="profile.activity === level.factor ? 'border-accent bg-accent-soft' : 'border-border'"
          :aria-pressed="profile.activity === level.factor"
          @click="profile.activity = level.factor"
        >
          <span :class="{ 'text-accent': profile.activity === level.factor }">{{ level.label }}</span>
          <span class="text-xs text-muted">{{ level.hint }}</span>
        </button>
      </div>
    </div>

    <label class="flex items-center justify-between gap-3 text-sm">
      <span>
        High protein
        <span class="block text-xs text-muted">{{ PROTEIN_G_PER_KG.high }} g per kg instead of {{ PROTEIN_G_PER_KG.standard }}. Good when cutting.</span>
      </span>
      <input v-model="highProtein" type="checkbox" class="size-5 w-5 shrink-0 accent-accent" />
    </label>

    <template v-if="result && macros">
      <div class="grid grid-cols-4 gap-2 rounded-lg bg-bg p-3 text-center text-sm tabular-nums">
        <div>
          <div class="font-semibold">{{ result.kcal }}</div>
          <div class="text-xs text-muted">kcal</div>
        </div>
        <div v-for="macro in MACROS" :key="macro.key">
          <div class="font-semibold">{{ macros[macro.key] }}g</div>
          <div class="flex items-center justify-center gap-1 text-xs text-muted">
            <span class="size-2 rounded-full" :class="macro.colour" />{{ macro.label }}
          </div>
        </div>
      </div>
      <p class="text-xs text-muted">
        {{ summary }} Protein is set per kg of bodyweight, fat is 25% of calories and carbs fill the rest. An estimate: adjust once a few
        weeks of weigh-ins show what's really happening.
      </p>
    </template>

    <button type="submit" class="rounded-lg bg-accent py-2.5 font-medium text-bg disabled:opacity-40" :disabled="!result">
      {{ saved ? 'Saved' : automatic ? 'Save details' : 'Use automatic targets' }}
    </button>
    <p class="text-xs text-muted">
      {{ automatic ? 'Automatic targets are on.' : 'Your own numbers are in use at the moment.' }} Changes apply from today. Earlier days
      keep the targets they had.
    </p>
  </form>
</template>
