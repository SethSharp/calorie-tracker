<script setup lang="ts">
import { Scale } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { db, isLive } from '../lib/db'

const props = defineProps<{ date: string }>()

const existing = useLiveQuery(() => db.weights.where('date').equals(props.date).filter(isLive).first(), undefined, () => props.date)

const kg = ref<number>()

watch(existing, (weight) => (kg.value = weight?.kg), { immediate: true })

// One weigh-in per day: saving again replaces it
async function save() {
  if (!kg.value || kg.value === existing.value?.kg) return

  if (existing.value) {
    await db.weights.update(existing.value.id, { kg: kg.value, updatedAt: Date.now() })
  } else {
    // Keyed by the date, so a double tap writes the same row twice instead of two weigh-ins for one day
    await db.weights.put({ id: `weight-${props.date}`, date: props.date, kg: kg.value, updatedAt: Date.now() })
  }
}
</script>

<template>
  <form class="flex items-center gap-3 rounded-2xl bg-surface p-4" @submit.prevent="save">
    <Scale class="size-5 shrink-0 text-accent" />
    <label class="flex flex-1 items-center gap-2 text-sm">
      <span class="flex-1">Weight <span v-if="!existing" class="text-muted">not logged</span></span>
      <input v-model.number="kg" type="number" inputmode="decimal" step="0.1" min="0" placeholder="kg" class="w-24" aria-label="Weight in kg" />
    </label>
    <button type="submit" class="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-bg disabled:opacity-40" :disabled="!kg || kg === existing?.kg">
      {{ existing ? 'Update' : 'Save' }}
    </button>
  </form>
</template>
