<script setup lang="ts">
import { ref } from 'vue'
import { db, tombstone, type Entry } from '../lib/db'
import { round, scale } from '../lib/nutrition'

const props = defineProps<{ entry: Entry }>()

const editing = ref(false)
const grams = ref(props.entry.grams)

async function save() {
  const food = props.entry.foodId ? await db.foods.get(props.entry.foodId) : undefined

  if (food && grams.value) {
    await db.entries.update(props.entry.id, {
      grams: grams.value,
      macros: scale(food.per100g, grams.value),
      updatedAt: Date.now(),
    })
  }

  editing.value = false
}

const remove = () => db.entries.update(props.entry.id, tombstone())
</script>

<template>
  <li class="py-2">
    <button class="flex w-full items-baseline justify-between gap-3 text-left" @click="editing = !editing">
      <span class="min-w-0 truncate">
        {{ entry.name }}
        <span v-if="entry.grams" class="text-xs text-muted">{{ round(entry.grams) }}g</span>
      </span>
      <span class="shrink-0 text-sm tabular-nums text-muted">{{ round(entry.macros.kcal) }}</span>
    </button>

    <div v-if="editing" class="mt-2 flex items-center gap-2">
      <template v-if="entry.foodId">
        <input v-model.number="grams" type="number" step="any" inputmode="decimal" class="w-24" aria-label="Grams" />
        <span class="text-sm text-muted">g</span>
        <button class="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-bg" @click="save">Save</button>
      </template>
      <button class="ml-auto px-3 py-2 text-sm text-danger" @click="remove">Delete</button>
    </div>
  </li>
</template>
