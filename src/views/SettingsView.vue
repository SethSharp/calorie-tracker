<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import MacroFields from '../components/MacroFields.vue'
import TargetCalculator from '../components/TargetCalculator.vue'
import { useSettings } from '../composables/useSettings'
import { exportBackup, importBackup } from '../lib/backup'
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

const importMessage = ref('')

async function onImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  try {
    importMessage.value = `Imported ${await importBackup(file)} records.`
  } catch {
    importMessage.value = "That file doesn't look like a backup."
  }

  input.value = ''
}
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

  <section class="grid gap-3 rounded-2xl bg-surface p-4">
    <h2 class="font-medium">Data</h2>
    <p class="text-sm text-muted">
      Everything lives on this device.
      <template v-if="persisted === false">
        Storage isn't marked persistent, so <strong>add the app to your home screen</strong> to stop Safari clearing it.
      </template>
      Export a backup now and then.
    </p>
    <div class="grid grid-cols-2 gap-2">
      <button class="rounded-lg border border-border py-2.5 text-sm" @click="exportBackup">Export</button>
      <label class="cursor-pointer rounded-lg border border-border py-2.5 text-center text-sm">
        Import
        <input type="file" accept="application/json" class="hidden" @change="onImport" />
      </label>
    </div>
    <p v-if="importMessage" class="text-sm text-muted">{{ importMessage }}</p>
  </section>
</template>
