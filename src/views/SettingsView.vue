<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import TargetCalculator from '../components/TargetCalculator.vue'
import { useSettings } from '../composables/useSettings'
import type { Settings } from '../lib/db'
import { MACROS, number, numbers } from '../lib/nutrition'
import { saveSettings } from '../lib/settings'

const MODES = [
  { manual: false, label: 'Automatic' },
  { manual: true, label: 'My own' },
]

const settings = useSettings()

const toForm = (value: Settings) => ({
  targets: { ...value.targets },
  manualCalories: !value.autoCalories,
  manualMacros: value.split === 'manual',
  waterMl: value.waterMl,
})

const form = ref(toForm(settings.value))
const saved = ref(false)

// Settings load async from Dexie; sync the form once they land
watch(settings, (value) => (form.value = toForm(value)))

async function save() {
  await saveSettings({
    ...settings.value,
    targets: numbers(form.value.targets),
    autoCalories: !form.value.manualCalories,
    split: form.value.manualMacros ? 'manual' : 'auto',
    waterMl: number(form.value.waterMl),
  })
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

  <TargetCalculator class="mb-4" />

  <details class="group mb-4 rounded-2xl bg-surface">
    <summary class="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
      <span>
        <span class="block font-medium">Daily targets</span>
        <span class="block text-sm text-muted">Water, or set your own calories and macros</span>
      </span>
      <ChevronDown class="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
    </summary>

    <form class="grid gap-3 px-4 pb-4" @submit.prevent="save">
      <div class="grid gap-1 text-sm">
        <span class="text-muted">Calories</span>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="mode in MODES"
            :key="mode.label"
            type="button"
            class="rounded-lg border py-2 disabled:opacity-40"
            :class="form.manualCalories === mode.manual ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
            :aria-pressed="form.manualCalories === mode.manual"
            :disabled="!mode.manual && !settings.profile"
            @click="form.manualCalories = mode.manual"
          >
            {{ mode.label }}
          </button>
        </div>
        <span v-if="!settings.profile" class="text-xs text-muted">Automatic needs your details, in the form above.</span>
      </div>

      <label v-if="form.manualCalories" class="grid gap-1 text-sm">
        <span class="text-muted">Calories (kcal)</span>
        <input v-model.number="form.targets.kcal" type="number" inputmode="numeric" min="0" step="any" required />
      </label>

      <div class="grid gap-1 text-sm">
        <span class="text-muted">Macros</span>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="mode in MODES"
            :key="mode.label"
            type="button"
            class="rounded-lg border py-2"
            :class="form.manualMacros === mode.manual ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
            :aria-pressed="form.manualMacros === mode.manual"
            @click="form.manualMacros = mode.manual"
          >
            {{ mode.label }}
          </button>
        </div>
      </div>

      <div v-if="form.manualMacros" class="grid grid-cols-3 gap-3">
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
      <p class="text-xs text-muted">Changes apply from today. Earlier days keep the targets they had.</p>
    </form>
  </details>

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
