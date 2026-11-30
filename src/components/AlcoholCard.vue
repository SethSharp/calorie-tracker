<script setup lang="ts">
import { Beer } from 'lucide-vue-next'
import { computed } from 'vue'
import { standardDrinks, totalAlcohol } from '../lib/alcohol'
import type { Entry } from '../lib/db'
import { formatAmount, round } from '../lib/nutrition'

const props = defineProps<{ entries: Entry[] }>()

const grams = computed(() => totalAlcohol(props.entries))
const drinks = computed(() => props.entries.filter((entry) => entry.alcoholG))
</script>

<template>
  <section v-if="drinks.length" class="flex items-center gap-3 rounded-2xl bg-surface p-4">
    <Beer class="size-5 shrink-0 text-accent" />
    <div class="min-w-0 flex-1">
      <div>
        Alcohol
        <strong class="tabular-nums">{{ formatAmount(standardDrinks(grams)) }}</strong>
        standard drink{{ formatAmount(standardDrinks(grams)) === '1' ? '' : 's' }}
      </div>
      <div class="truncate text-xs text-muted">{{ round(grams) }} g of alcohol from {{ drinks.map((entry) => entry.name).join(', ') }}</div>
    </div>
  </section>
</template>
