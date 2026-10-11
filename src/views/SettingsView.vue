<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import MacroFields from '../components/MacroFields.vue'
import TargetCalculator from '../components/TargetCalculator.vue'
import { useSettings } from '../composables/useSettings'
import { db, SETTINGS_ID, type Macros } from '../lib/db'

const settings = useSettings()

const targets = ref<Macros>({ ...settings.value.targets })
const waterMl = ref(settings.value.waterMl)
const saved = ref(false)

// Settings load async from Dexie; sync the form once they land
watch(settings, (value) => {
  targets.value = { ...value.targets }
  waterMl.value = value.waterMl
})

async function save() {
  await db.settings.put({ ...settings.value, id: SETTINGS_ID, targets: { ...targets.value }, waterMl: waterMl.value, updatedAt: Date.now() })
  saved.value = true
  setTimeout(() => (saved.value = false), 2000)
}

const persisted = ref<boolean>()
onMounted(async () => (persisted.value = await navigator.storage?.persisted?.()))
</script>

<template>
  <h1 class="mb-4 text-lg font-semibold">Settings</h1>

  <form class="mb-4 grid gap-3 rounded-2xl bg-surface p-4" @submit.prevent="save">
    <h2 class="font-medium">Daily targets</h2>
    <MacroFields v-model="targets" />
    <label class="grid gap-1 text-sm">
      <span class="text-muted">Water (ml)</span>
      <input v-model.number="waterMl" type="number" inputmode="numeric" min="0" step="any" />
    </label>
    <button type="submit" class="rounded-lg bg-accent py-2.5 font-medium text-bg">{{ saved ? 'Saved' : 'Save targets' }}</button>
  </form>

  <TargetCalculator class="mb-4" />

  <p v-if="persisted === false" class="rounded-2xl border border-border p-4 text-sm text-muted">
    Data lives only on this device. <strong>Add the app to your home screen</strong> so Safari doesn't clear it.
  </p>
</template>
