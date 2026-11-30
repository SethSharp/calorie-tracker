<script setup lang="ts">
import type { Macros } from '../lib/db'
import { MACROS, round } from '../lib/nutrition'

defineProps<{ macros: Macros }>()
</script>

<template>
  <span class="inline-flex gap-2 tabular-nums">
    <span v-for="macro in MACROS" :key="macro.key">
      <span class="font-semibold" :class="macro.text" :title="macro.label">{{ macro.label[0] }}</span>
      {{ round(macros[macro.key]) }}
    </span>
  </span>
</template>
