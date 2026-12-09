<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import LiftChart from '../components/LiftChart.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { formatDay } from '../lib/date'
import { db, isLive, type Exercise, type WorkoutSet } from '../lib/db'
import { formatSets, topSet } from '../lib/train'

const props = defineProps<{ id: string }>()

const router = useRouter()

const exercise = useLiveQuery(() => db.exercises.get(props.id), undefined)
const sets = useLiveQuery(() => db.sets.where('exerciseId').equals(props.id).filter(isLive).toArray(), [])

// Newest first
const sessions = computed(() => {
  const byDate = new Map<string, WorkoutSet[]>()

  for (const set of sets.value) byDate.set(set.date, [...(byDate.get(set.date) ?? []), set])

  return [...byDate].map(([date, done]) => ({ date, sets: done, top: topSet(done)! })).sort((a, b) => b.date.localeCompare(a.date))
})

const unit = computed(() => (exercise.value?.bodyweight ? 'reps' : 'kg'))
const points = computed(() =>
  sessions.value.map((session) => ({ date: session.date, value: exercise.value?.bodyweight ? session.top.reps : (session.top.kg ?? 0) })).reverse(),
)
const best = computed(() => topSet(sessions.value.map((session) => session.top)))

const update = (values: Partial<Pick<Exercise, 'name' | 'perSide' | 'bodyweight'>>) =>
  db.exercises.update(props.id, { ...values, updatedAt: Date.now() })

function rename(event: Event) {
  const input = event.target as HTMLInputElement
  const name = input.value.trim()

  if (name) update({ name })
  else input.value = exercise.value?.name ?? ''
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="min-w-0 truncate text-lg font-semibold">{{ exercise?.name ?? 'Exercise' }}</h1>
  </header>

  <section v-if="sessions.length" class="mb-3 rounded-2xl bg-surface p-4">
    <div class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="font-medium">Top set per session</h2>
      <span v-if="best" class="text-sm tabular-nums text-muted">best {{ formatSets([best]) }}</span>
    </div>

    <LiftChart v-if="points.length > 1" :points :unit />
    <p v-else class="text-sm text-muted">One session so far. The chart starts with the second.</p>
  </section>

  <section class="mb-3 rounded-2xl bg-surface p-4">
    <h2 class="mb-1 font-medium">History</h2>

    <ul v-if="sessions.length" class="divide-y divide-border">
      <li v-for="session in sessions" :key="session.date">
        <RouterLink :to="{ name: 'train', query: { date: session.date } }" class="flex items-baseline justify-between gap-3 py-2.5 text-sm">
          <span class="shrink-0 text-muted">{{ formatDay(session.date) }}</span>
          <span class="min-w-0 text-right tabular-nums">{{ formatSets(session.sets) }}</span>
        </RouterLink>
      </li>
    </ul>
    <p v-else class="text-sm text-muted">Not logged yet.</p>
  </section>

  <section v-if="exercise" class="grid gap-3 rounded-2xl bg-surface p-4">
    <label class="grid gap-1 text-sm">
      <span class="text-muted">Name</span>
      <input :value="exercise.name" @change="rename" />
      <span class="text-xs text-muted">Renaming keeps the history. To do a different exercise for a day, swap it on Train. To change it for good, edit the session in Programme.</span>
    </label>

    <label class="flex items-center justify-between gap-3 text-sm">
      <span>Each side separately <span class="block text-xs text-muted">Reps are per arm or leg</span></span>
      <input type="checkbox" class="size-5 w-auto accent-accent" :checked="!!exercise.perSide" @change="update({ perSide: !exercise.perSide })" />
    </label>

    <label class="flex items-center justify-between gap-3 text-sm">
      <span>Bodyweight <span class="block text-xs text-muted">No weight to log, only reps</span></span>
      <input type="checkbox" class="size-5 w-auto accent-accent" :checked="!!exercise.bodyweight" @change="update({ bodyweight: !exercise.bodyweight })" />
    </label>
  </section>
</template>
