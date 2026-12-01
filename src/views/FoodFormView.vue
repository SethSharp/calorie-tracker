<script setup lang="ts">
import { ArrowLeft, LoaderCircle } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MacroFields from '../components/MacroFields.vue'
import { toDateKey } from '../lib/date'
import { db, newId, tombstone, type Food, type Macros, type Micros, type Slot } from '../lib/db'
import { logFood, slotForNow } from '../lib/log'
import { cleanMicros, hasMicros, MICROS } from '../lib/micros'
import { kjToKcal, numbers, round, ZERO } from '../lib/nutrition'
import { lookupBarcode } from '../lib/openFoodFacts'

const props = defineProps<{ id?: string }>()

const route = useRoute()
const router = useRouter()

const form = ref({
  name: '',
  brand: '',
  servingGrams: undefined as number | undefined,
  per100g: { ...ZERO } as Macros,
  micros: {} as Micros,
  abv: undefined as number | undefined,
})

const kj = ref<number>()

const barcode = route.query.barcode as string | undefined
const lookup = ref<'loading' | 'found' | 'missing' | 'offline'>()

if (barcode) {
  lookup.value = 'loading'

  lookupBarcode(barcode)
    .then((product) => {
      if (!product) return (lookup.value = 'missing')

      form.value = {
        name: product.name,
        brand: product.brand ?? '',
        servingGrams: product.servingGrams,
        per100g: product.per100g,
        micros: { ...product.micros },
        abv: product.abv,
      }
      lookup.value = 'found'
    })
    .catch(() => (lookup.value = 'offline'))
}

const LOOKUP_MESSAGES = {
  found: 'Found on Open Food Facts. Check it against the label, then save.',
  missing: "Not on Open Food Facts yet. Enter it from the label and it'll scan instantly next time.",
  offline: "Couldn't reach Open Food Facts. Enter it from the label.",
}

if (props.id) {
  db.foods.get(props.id).then((food) => {
    if (!food) return

    form.value = {
      name: food.name,
      brand: food.brand ?? '',
      servingGrams: food.servingGrams,
      per100g: { ...food.per100g },
      micros: { ...food.micros },
      abv: food.abv,
    }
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
    per100g: numbers(form.value.per100g),
    micros: cleanMicros(form.value.micros),
    abv: form.value.abv || undefined,
    updatedAt: Date.now(),
  }

  if (props.id) {
    await db.foods.update(props.id, values)

    return router.back()
  }

  const food: Food = { id: newId(), barcode, source: lookup.value === 'found' ? 'off' : 'manual', ...values }
  await db.foods.add(food)

  // Created while logging, so log one serving and go back with it ready to adjust
  if (route.query.return === 'add') {
    const date = (route.query.date as string | undefined) ?? toDateKey()
    const slot = (route.query.slot as Slot | undefined) ?? slotForNow()

    await logFood(food, date, slot)

    return router.replace({ name: 'add', query: { date, slot } })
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

  <div v-if="lookup === 'loading'" class="flex items-center justify-center gap-2 py-12 text-sm text-muted">
    <LoaderCircle class="size-4 animate-spin" /> Looking up {{ barcode }}
  </div>

  <form v-else class="grid gap-4" @submit.prevent="save">
    <p v-if="lookup" class="rounded-2xl bg-accent-soft p-4 text-sm">{{ LOOKUP_MESSAGES[lookup] }}</p>

    <section class="grid gap-3 rounded-2xl bg-surface p-4">
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Name</span>
        <input v-model="form.name" required />
      </label>
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Brand (optional)</span>
        <input v-model="form.brand" />
      </label>
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Serving size (g)</span>
        <input v-model.number="form.servingGrams" type="number" step="any" inputmode="decimal" min="0" placeholder="100" />
        <span class="text-xs text-muted">Logging adds one serving at a time. Left blank, a serving is 100g.</span>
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

    <section class="grid gap-3 rounded-2xl bg-surface p-4">
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Alcohol (% ABV, drinks only)</span>
        <input v-model.number="form.abv" type="number" step="any" inputmode="decimal" min="0" max="100" placeholder="0" />
        <span class="text-xs text-muted">
          For beer, wine and spirits. Set the serving size to the pour in ml (a 375 ml can is 375) and it counts towards the day's standard
          drinks. The calories above already include the alcohol.
        </span>
      </label>
    </section>

    <details class="rounded-2xl bg-surface" :open="hasMicros(form.micros)">
      <summary class="cursor-pointer p-4 font-medium">
        Vitamins and minerals <span class="text-sm font-normal text-muted">per 100g, optional</span>
      </summary>
      <div class="grid grid-cols-3 gap-3 px-4 pb-4">
        <label v-for="micro in MICROS" :key="micro.key" class="grid min-w-0 gap-1 text-sm">
          <span class="text-muted">{{ micro.label }} ({{ micro.unit }})</span>
          <input v-model.number="form.micros[micro.key]" type="number" step="any" inputmode="decimal" min="0" />
        </label>
      </div>
    </details>

    <button type="submit" class="rounded-lg bg-accent py-3 font-medium text-bg">Save</button>
    <button v-if="id" type="button" class="py-2 text-sm text-danger" @click="remove">Delete food</button>
  </form>
</template>
