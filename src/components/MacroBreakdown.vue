<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Macros } from '../lib/db'
import type { Contribution } from '../lib/log'
import { ENERGY, MACROS, round, sum } from '../lib/nutrition'

const COLLAPSED_ROWS = 5

const TABS = [ENERGY, ...MACROS]

const props = defineProps<{ items: Contribution[] }>()

const active = ref<keyof Macros>('protein')
const expanded = ref(false)

const tab = computed(() => TABS.find((option) => option.key === active.value)!)

// The same food eaten twice counts once, added up
const foods = computed(() => {
  const byName = new Map<string, Macros[]>()

  for (const item of props.items) byName.set(item.name, [...(byName.get(item.name) ?? []), item.macros])

  return [...byName].map(([name, list]) => ({ name, macros: sum(list) }))
})

const totals = computed(() => sum(foods.value.map((food) => food.macros)))

const ranked = computed(() =>
  foods.value
    .map((food) => ({ name: food.name, value: food.macros[active.value] }))
    .filter((food) => round(food.value) > 0)
    .sort((a, b) => b.value - a.value),
)

const visible = computed(() => (expanded.value ? ranked.value : ranked.value.slice(0, COLLAPSED_ROWS)))
</script>

<template>
  <div>
    <div class="mb-3 grid grid-cols-4 gap-1" role="tablist">
      <button
        v-for="option in TABS"
        :key="option.key"
        role="tab"
        class="rounded-lg border px-1 py-1.5 text-center"
        :class="active === option.key ? 'border-accent bg-accent-soft' : 'border-transparent'"
        :aria-selected="active === option.key"
        @click="active = option.key"
      >
        <span class="flex items-center justify-center gap-1 text-xs text-muted">
          <span class="size-2 rounded-full" :class="option.colour" />{{ option.label }}
        </span>
        <span class="text-sm font-semibold tabular-nums">{{ round(totals[option.key]) }}{{ option.key === 'kcal' ? '' : 'g' }}</span>
      </button>
    </div>

    <ol v-if="ranked.length" class="grid gap-2.5">
      <li v-for="food in visible" :key="food.name">
        <div class="mb-1 flex items-baseline justify-between gap-3 text-sm">
          <span class="min-w-0 truncate">{{ food.name }}</span>
          <span class="shrink-0 tabular-nums">
            {{ round(food.value) }}{{ tab.key === 'kcal' ? '' : 'g' }}
            <span class="text-xs text-muted">{{ round((food.value / totals[active]) * 100) }}%</span>
          </span>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-border">
          <div class="h-full rounded-full" :class="tab.colour" :style="{ width: `${(food.value / ranked[0].value) * 100}%` }" />
        </div>
      </li>
    </ol>

    <p v-else class="py-4 text-center text-sm text-muted">Nothing with {{ tab.label.toLowerCase() }} logged yet.</p>

    <button v-if="ranked.length > COLLAPSED_ROWS" class="mt-3 w-full text-center text-sm text-accent" @click="expanded = !expanded">
      {{ expanded ? 'Show top 5' : `Show all ${ranked.length}` }}
    </button>
  </div>
</template>
