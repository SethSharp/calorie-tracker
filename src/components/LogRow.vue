<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import type { Entry, Macros } from '../lib/db'
import { setServings } from '../lib/log'
import { round } from '../lib/nutrition'
import MacroLine from './MacroLine.vue'
import ServingStepper from './ServingStepper.vue'

// One row in the Add list. Tapping logs a single serving; once logged, the stepper takes over
const props = defineProps<{
  name: string
  detail?: string
  // Per serving
  macros: Macros
  entry?: Entry
}>()

const emit = defineEmits<{ add: [] }>()

// The stepper only appears once the database reports the new entry. Ignore taps in that gap
const adding = ref(false)

watch(
  () => props.entry,
  () => (adding.value = false),
)

function add() {
  if (adding.value || props.entry) return

  adding.value = true
  emit('add')
}
</script>

<template>
  <li class="flex items-center gap-3 py-2.5">
    <component :is="entry ? 'div' : 'button'" class="min-w-0 flex-1 text-left" @click="add">
      <span class="flex items-center gap-1.5">
        <slot name="icon" />
        <span class="truncate">{{ name }}</span>
      </span>
      <span class="flex flex-wrap gap-x-2 text-xs text-muted">
        <span class="tabular-nums">{{ round(macros.kcal) }} kcal</span>
        <MacroLine :macros />
        <span v-if="detail">{{ detail }}</span>
      </span>
    </component>

    <ServingStepper v-if="entry" :model-value="entry.servings ?? 1" @update:model-value="setServings(entry, $event)" />
    <button v-else class="shrink-0 rounded-full bg-accent-soft p-2 text-accent" :aria-label="`Add ${name}`" :disabled="adding" @click="add">
      <Plus class="size-4" />
    </button>
  </li>
</template>
