<script setup lang="ts">
import { ArrowDown, ArrowLeft, ArrowUp, Plus, X } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTrain } from '../composables/useTrain'
import { db, isLive, newId, tombstone, type Exercise, type RoutineItem } from '../lib/db'

const props = defineProps<{ id?: string }>()

const router = useRouter()
const { routines, exercises } = useTrain()

interface Row {
  // The exercise this row started as. Typing another name swaps the exercise, it doesn't rename this one
  exerciseId?: string
  name: string
  sets: number
  repMin: number
  repMax: number
}

const name = ref('')
const rows = ref<Row[]>([])

const blank = (): Row => ({ name: '', sets: 3, repMin: 8, repMax: 12 })

if (props.id) {
  Promise.all([db.routines.get(props.id), db.exercises.toArray()]).then(([routine, all]) => {
    if (!routine || !isLive(routine)) return router.replace({ name: 'programme' })

    const names = new Map(all.map((exercise) => [exercise.id, exercise.name]))

    name.value = routine.name
    rows.value = routine.items.map((item) => ({ ...item, name: names.get(item.exerciseId) ?? '' }))
  })
} else {
  rows.value = [blank()]
}

function move(index: number, by: number) {
  const [row] = rows.value.splice(index, 1)

  rows.value.splice(index + by, 0, row)
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

async function save() {
  const now = Date.now()
  const live = exercises.value.filter(isLive)
  const created: Exercise[] = []

  const items = rows.value
    .filter((row) => row.name.trim())
    .map((row): RoutineItem => {
      const own = exercises.value.find((exercise) => exercise.id === row.exerciseId)
      const known = [...live, ...created].find((exercise) => same(exercise.name, row.name))
      let exerciseId = own && same(own.name, row.name) ? own.id : known?.id

      if (!exerciseId) {
        exerciseId = newId()
        created.push({ id: exerciseId, name: row.name.trim(), updatedAt: now })
      }

      const sets = Math.max(1, Math.round(row.sets) || 1)
      const repMin = Math.max(1, Math.round(row.repMin) || 1)

      return { exerciseId, sets, repMin, repMax: Math.max(repMin, Math.round(row.repMax) || repMin) }
    })
    // Sets are logged per exercise per day, so the same one twice in a session would share its ticks
    .filter((item, index, all) => all.findIndex((other) => other.exerciseId === item.exerciseId) === index)

  await db.transaction('rw', db.routines, db.exercises, async () => {
    await db.exercises.bulkAdd(created)

    if (props.id) {
      await db.routines.update(props.id, { name: name.value.trim(), items, updatedAt: now })
    } else {
      const order = Math.max(-1, ...routines.value.map((routine) => routine.order)) + 1

      await db.routines.add({ id: newId(), name: name.value.trim(), order, items, updatedAt: now })
    }
  })

  router.back()
}

async function remove() {
  if (!confirm(`Delete ${name.value.trim() || 'this session'}? Workouts already logged are kept.`)) return

  await db.routines.update(props.id!, tombstone())
  router.back()
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">{{ id ? 'Edit session' : 'New session' }}</h1>
  </header>

  <form class="grid gap-4" @submit.prevent="save">
    <section class="rounded-2xl bg-surface p-4">
      <label class="grid gap-1 text-sm">
        <span class="text-muted">Name</span>
        <input v-model="name" required placeholder="Anterior 1" />
      </label>
    </section>

    <datalist id="exercise-names">
      <option v-for="exercise in exercises.filter(isLive)" :key="exercise.id" :value="exercise.name" />
    </datalist>

    <section v-for="(row, index) in rows" :key="index" class="grid gap-3 rounded-2xl bg-surface p-4">
      <div class="flex items-center gap-1">
        <input v-model="row.name" list="exercise-names" placeholder="Exercise" :aria-label="`Exercise ${index + 1}`" />
        <button type="button" class="p-2 text-muted disabled:opacity-30" :disabled="!index" aria-label="Move up" @click="move(index, -1)">
          <ArrowUp class="size-4" />
        </button>
        <button type="button" class="p-2 text-muted disabled:opacity-30" :disabled="index === rows.length - 1" aria-label="Move down" @click="move(index, 1)">
          <ArrowDown class="size-4" />
        </button>
        <button type="button" class="-mr-1 p-2 text-muted" aria-label="Remove exercise" @click="rows.splice(index, 1)">
          <X class="size-4" />
        </button>
      </div>

      <div class="grid grid-cols-3 gap-3 text-sm">
        <label class="grid gap-1">
          <span class="text-muted">Sets</span>
          <input v-model.number="row.sets" type="number" inputmode="numeric" min="1" step="1" required />
        </label>
        <label class="grid gap-1">
          <span class="text-muted">Reps from</span>
          <input v-model.number="row.repMin" type="number" inputmode="numeric" min="1" step="1" required />
        </label>
        <label class="grid gap-1">
          <span class="text-muted">Reps to</span>
          <input v-model.number="row.repMax" type="number" inputmode="numeric" min="1" step="1" required />
        </label>
      </div>
    </section>

    <button type="button" class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm" @click="rows.push(blank())">
      <Plus class="size-4" /> Add exercise
    </button>

    <p class="text-xs text-muted">
      Pick an exercise you already have to keep its history, or type a new name to add one. Past workouts aren't changed by editing a session.
    </p>

    <button type="submit" class="rounded-lg bg-accent py-3 font-medium text-bg disabled:opacity-40" :disabled="!rows.some((row) => row.name.trim())">Save</button>
    <button v-if="id" type="button" class="py-2 text-sm text-danger" @click="remove">Delete session</button>
  </form>
</template>
