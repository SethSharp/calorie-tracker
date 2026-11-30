<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import TargetCalculator from '../components/TargetCalculator.vue'
import { useSettings } from '../composables/useSettings'
import { useWeights } from '../composables/useWeights'
import { db, SETTINGS_ID, type Settings } from '../lib/db'
import { MACROS } from '../lib/nutrition'
import { PROTEIN_G_PER_KG, splitMacros } from '../lib/targets'

const SPLITS = [
  { key: 'auto', label: 'Auto from weight' },
  { key: 'manual', label: 'Manual' },
] as const

const settings = useSettings()
const { latest } = useWeights()

const toForm = (value: Settings) => ({
  targets: { ...value.targets },
  split: value.split ?? ('auto' as const),
  highProtein: !!value.highProtein,
  waterMl: value.waterMl,
})

const form = ref(toForm(settings.value))
const saved = ref(false)

// Settings load async from Dexie; sync the form once they land
watch(settings, (value) => (form.value = toForm(value)))

const weightKg = computed(() => latest.value?.trend)
const auto = computed(() => splitMacros(form.value.targets.kcal || 0, weightKg.value, form.value.highProtein))

const explanation = computed(() => {
  const perKg = PROTEIN_G_PER_KG[form.value.highProtein ? 'high' : 'standard']

  return weightKg.value
    ? `Protein is ${perKg} g per kg of your ${weightKg.value.toFixed(1)} kg trend weight, fat is 25% of calories and carbs fill the rest. It follows your weight as it changes.`
    : `Log a weigh-in and protein is set at ${perKg} g per kg of bodyweight. Until then it's a share of your calories.`
})

async function save() {
  await db.settings.put({ ...settings.value, ...form.value, targets: { ...form.value.targets }, id: SETTINGS_ID, updatedAt: Date.now() })
  saved.value = true
  setTimeout(() => (saved.value = false), 2000)
}

// Dev build only. The constant condition lets the bundler drop the sample data from production entirely
const loadSeeder = import.meta.env.DEV ? () => import('../lib/seed') : undefined
const sampleStatus = ref('')

async function seedSample() {
  const { days, entries, weights } = await (await loadSeeder!()).seedSampleData()

  sampleStatus.value = `Added ${entries} entries and ${weights} weigh-ins across ${days} days.`
}

async function clearSample() {
  await (await loadSeeder!()).clearSampleData()
  sampleStatus.value = 'Sample data removed.'
}

const persisted = ref<boolean>()
onMounted(async () => (persisted.value = await navigator.storage?.persisted?.()))
</script>

<template>
  <h1 class="mb-4 text-lg font-semibold">Settings</h1>

  <form class="mb-4 grid gap-3 rounded-2xl bg-surface p-4" @submit.prevent="save">
    <h2 class="font-medium">Daily targets</h2>

    <label class="grid gap-1 text-sm">
      <span class="text-muted">Calories (kcal)</span>
      <input v-model.number="form.targets.kcal" type="number" inputmode="numeric" min="0" step="any" required />
    </label>

    <div class="grid gap-1 text-sm">
      <span class="text-muted">Macro split</span>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="option in SPLITS"
          :key="option.key"
          type="button"
          class="rounded-lg border py-2"
          :class="form.split === option.key ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
          :aria-pressed="form.split === option.key"
          @click="form.split = option.key"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <template v-if="form.split === 'auto'">
      <label class="flex items-center justify-between gap-3 text-sm">
        <span>
          High protein
          <span class="block text-xs text-muted">{{ PROTEIN_G_PER_KG.high }} g per kg instead of {{ PROTEIN_G_PER_KG.standard }}. Good when cutting.</span>
        </span>
        <input v-model="form.highProtein" type="checkbox" class="size-5 w-5 shrink-0 accent-accent" />
      </label>

      <div class="grid grid-cols-3 gap-2 rounded-lg bg-bg p-3 text-center text-sm tabular-nums">
        <div v-for="macro in MACROS" :key="macro.key">
          <div class="font-semibold">{{ auto[macro.key] }}g</div>
          <div class="flex items-center justify-center gap-1 text-xs text-muted">
            <span class="size-2 rounded-full" :class="macro.colour" />{{ macro.label }}
          </div>
        </div>
      </div>
      <p class="text-xs text-muted">{{ explanation }}</p>
    </template>

    <div v-else class="grid grid-cols-3 gap-3">
      <label v-for="macro in MACROS" :key="macro.key" class="grid min-w-0 gap-1 text-sm">
        <span class="text-muted">{{ macro.label }} (g)</span>
        <input v-model.number="form.targets[macro.key]" type="number" inputmode="decimal" min="0" step="any" />
      </label>
    </div>

    <label class="grid gap-1 text-sm">
      <span class="text-muted">Water (ml)</span>
      <input v-model.number="form.waterMl" type="number" inputmode="numeric" min="0" step="any" />
    </label>

    <button type="submit" class="rounded-lg bg-accent py-2.5 font-medium text-bg">{{ saved ? 'Saved' : 'Save targets' }}</button>
  </form>

  <TargetCalculator class="mb-4" />

  <section v-if="loadSeeder" class="mb-4 grid gap-3 rounded-2xl border border-dashed border-border p-4">
    <div>
      <h2 class="font-medium">Sample data</h2>
      <p class="text-sm text-muted">Development only. Fills the last 25 days with foods, meals, water and weigh-ins. Your own entries are left alone.</p>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="rounded-lg bg-accent py-2.5 text-sm font-medium text-bg" @click="seedSample">Seed 25 days</button>
      <button type="button" class="rounded-lg border border-border py-2.5 text-sm" @click="clearSample">Remove sample</button>
    </div>
    <p v-if="sampleStatus" class="text-sm text-muted" aria-live="polite">{{ sampleStatus }}</p>
  </section>

  <p v-if="persisted === false" class="rounded-2xl border border-border p-4 text-sm text-muted">
    Data lives only on this device. <strong>Add the app to your home screen</strong> so Safari doesn't clear it.
  </p>
</template>
