<script setup lang="ts">
import { Ruler } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { daysBetween, formatAgo } from '../lib/date'
import { db, isLive } from '../lib/db'

const props = defineProps<{ date: string }>()

const existing = useLiveQuery(() => db.waists.where('date').equals(props.date).filter(isLive).first(), undefined, () => props.date)

// The last reading and how long ago, to measure against
const last = useLiveQuery(() => db.waists.where('date').below(props.date).reverse().filter(isLive).first(), undefined, () => props.date)
const hint = computed(() => {
  if (existing.value) return ''

  return last.value ? `${last.value.cm} cm ${formatAgo(daysBetween(last.value.date, props.date))}` : 'not logged'
})

const cm = ref<number>()

watch(existing, (waist) => (cm.value = waist?.cm), { immediate: true })

// One measurement per day: saving again replaces it
async function save() {
  if (!cm.value || cm.value === existing.value?.cm) return

  if (existing.value) {
    await db.waists.update(existing.value.id, { cm: cm.value, updatedAt: Date.now() })
  } else {
    // Keyed by the date, so a double tap writes the same row twice instead of two measurements for one day
    await db.waists.put({ id: `waist-${props.date}`, date: props.date, cm: cm.value, updatedAt: Date.now() })
  }
}
</script>

<template>
  <form class="flex items-center gap-3 rounded-2xl bg-surface p-4" @submit.prevent="save">
    <Ruler class="size-5 shrink-0 text-accent" />
    <label class="flex flex-1 items-center gap-2 text-sm">
      <span class="flex-1">Waist <span v-if="hint" class="text-muted">{{ hint }}</span></span>
      <input v-model.number="cm" type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="cm" class="w-24" aria-label="Waist in cm" />
    </label>
    <button type="submit" class="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-bg disabled:opacity-40" :disabled="!cm || cm === existing?.cm">
      {{ existing ? 'Update' : 'Save' }}
    </button>
  </form>
</template>
