<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MacroFields from '../components/MacroFields.vue'
import { db, newId, tombstone, type Macros } from '../lib/db'
import { kjToKcal, round, ZERO } from '../lib/nutrition'

const props = defineProps<{ id?: string }>()

const route = useRoute()
const router = useRouter()

const form = ref({
  name: '',
  brand: '',
  servingGrams: undefined as number | undefined,
  per100g: { ...ZERO } as Macros,
})

const kj = ref<number>()

if (props.id) {
  db.foods.get(props.id).then((food) => {
    if (!food) return

    form.value = { name: food.name, brand: food.brand ?? '', servingGrams: food.servingGrams, per100g: { ...food.per100g } }
  })
}

// AU labels lead with kJ
function convertKj() {
  if (kj.value) form.value.per100g.kcal = round(kjToKcal(kj.value))
}

async function save() {
  const values = {
    name: form.value.name.trim(),
    brand: form.value.brand.trim() || undefined,
    servingGrams: form.value.servingGrams || undefined,
    per100g: { ...form.value.per100g },
    updatedAt: Date.now(),
  }

  if (props.id) {
    await db.foods.update(props.id, values)

    return router.back()
  }

  const id = newId()
  await db.foods.add({ id, source: 'manual', ...values })

  if (route.query.return === 'add') {
    return router.replace({ name: 'add', query: { date: route.query.date, slot: route.query.slot, food: id } })
  }

  router.back()
}

async function remove() {
  await db.foods.update(props.id!, tombstone())
  router.back()
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">{{ id ? 'Edit food' : 'New food' }}</h1>
  </header>

  <form class="grid gap-4" @submit.prevent="save">
    <section class="grid gap-3 rounded-2xl bg-surface p-4">
      <input v-model="form.name" placeholder="Name" required />
      <input v-model="form.brand" placeholder="Brand (optional)" />
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Serving size (g, optional)</span>
        <input v-model.number="form.servingGrams" type="number" step="any" inputmode="decimal" min="0" />
      </label>
    </section>

    <section class="grid gap-3 rounded-2xl bg-surface p-4">
      <h2 class="font-medium">Per 100g</h2>

      <label class="grid gap-1 text-sm">
        <span class="text-muted">Energy (kJ), fills in kcal</span>
        <input v-model.number="kj" type="number" step="any" inputmode="decimal" min="0" @input="convertKj" />
      </label>

      <MacroFields v-model="form.per100g" />
    </section>

    <button type="submit" class="rounded-lg bg-accent py-3 font-medium text-bg">Save</button>
    <button v-if="id" type="button" class="py-2 text-sm text-danger" @click="remove">Delete food</button>
  </form>
</template>
