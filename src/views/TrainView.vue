<script setup lang="ts">
import { Plus, SlidersHorizontal } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ExerciseCard from '../components/ExerciseCard.vue'
import ExercisePicker from '../components/ExercisePicker.vue'
import TrainStrip from '../components/TrainStrip.vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { useToday } from '../composables/useToday'
import { useTrain } from '../composables/useTrain'
import { dayRange, formatDay, fromDateKey, isDateKey, shiftDate, toDateKey } from '../lib/date'
import { db, isLive, type RoutineItem } from '../lib/db'
import { ensureProgramme } from '../lib/programme'
import {
  addExercise,
  buildPlan,
  finishWorkout,
  MAKE_UP_DAYS,
  lastSets,
  moveDay,
  nextFreeDay,
  owedOn,
  removeExercise,
  routineFor,
  setRoutine,
  swapExercise,
  undoMove,
  type PlanDay,
} from '../lib/train'

const DAYS_BACK = 14
const DAYS_AHEAD = 7

const route = useRoute()
const router = useRouter()

const today = useToday()
const date = computed(() => (isDateKey(route.query.date) ? route.query.date : today.value))

const { routines, loaded, exercisesById, workouts, drafts, moves, schedule } = useTrain()
const sets = useLiveQuery(() => db.sets.filter(isLive).toArray(), [])

const seeded = ref(false)

onMounted(async () => {
  await ensureProgramme()
  seeded.value = true
})

// How recently a set must have gone in for a workout to count as still under way at midnight
const UNDER_WAY_MS = 2 * 60 * 60_000

// A late session that runs past midnight stays on screen instead of flipping to the new, empty day
watch(today, (_, before) => {
  const recent = (row: { date: string; updatedAt: number }) => row.date === before && Date.now() - row.updatedAt < UNDER_WAY_MS
  const underWay = sets.value.some(recent) || drafts.value.some(recent)

  if (!route.query.date && underWay) router.replace({ query: { date: before } })
})

const input = computed(() => ({
  schedule: schedule.value,
  moves: moves.value,
  workouts: workouts.value,
  routines: routines.value,
  today: today.value,
}))

const plan = computed(() => buildPlan(input.value, shiftDate(today.value, DAYS_AHEAD)))
const planByDate = computed(() => new Map(plan.value.map((day) => [day.date, day])))
const stripDays = computed(() =>
  dayRange(shiftDate(today.value, -DAYS_BACK), shiftDate(today.value, DAYS_AHEAD)).map(
    (key): PlanDay => planByDate.value.get(key) ?? { date: key, status: 'rest' },
  ),
)

const day = computed<PlanDay>(() => planByDate.value.get(date.value) ?? { date: date.value, status: 'rest' })
const workout = computed(() => workouts.value.find((candidate) => candidate.date === date.value))
const draft = computed(() => drafts.value.find((candidate) => candidate.date === date.value))
const saved = computed(() => workout.value ?? draft.value)
const owed = computed(() => owedOn(plan.value, today.value))
const upcoming = computed(() => plan.value.find((candidate) => candidate.date > today.value && candidate.status === 'upcoming'))
const freeDay = computed(() => nextFreeDay(date.value, input.value))

// A session chosen by hand, and whether one was started on a day that had none planned
const picked = ref<string>()
const started = ref(false)
const adding = ref(false)

watch(date, () => {
  picked.value = undefined
  started.value = false
  adding.value = false
})

// What's on the cards: the logged workout's session, else the one picked, else the rotation's next
const routine = computed(() => {
  if (saved.value) return routines.value.find((candidate) => candidate.id === saved.value!.routineId)

  return (
    routines.value.find((candidate) => candidate.id === (picked.value ?? day.value.routineId)) ??
    routineFor(date.value, workouts.value, routines.value)
  )
})

// Sets are logged against this. A workout whose session has since been deleted keeps its own name
const session = computed(() => routine.value ?? (saved.value ? { id: saved.value.routineId, name: saved.value.name } : undefined))

const daySets = computed(() => sets.value.filter((set) => set.date === date.value))

// The day's own exercises if any were changed, else the session's. Then anything else logged that day
// (the session may have been edited since), shown but never saved into the day's list
const items = computed<RoutineItem[]>(() => {
  const planned = saved.value?.items ?? routine.value?.items ?? []
  const extra = [...new Set(daySets.value.map((set) => set.exerciseId))].filter((id) => !planned.some((item) => item.exerciseId === id))

  return [...planned, ...extra.map((exerciseId) => ({ exerciseId, sets: 0, repMin: 0, repMax: 0 }))]
})

// What the day's list falls back to when it has none of its own
const sessionItems = computed(() => routine.value?.items ?? [])

const taken = computed(() => items.value.map((item) => item.exerciseId))

const logging = computed(() => date.value <= today.value && (!!saved.value || started.value || day.value.status === 'due'))

// Only for a session logged as it happened. One typed in afterwards has no real start time
const minutes = computed(() => {
  const { date: day, startedAt, finishedAt } = workout.value ?? {}

  if (!startedAt || !finishedAt || toDateKey(new Date(startedAt)) !== day) return undefined

  return Math.max(1, Math.round((finishedAt - startedAt) / 60_000))
})

const weekday = (key: string) => fromDateKey(key).toLocaleDateString('en-AU', { weekday: 'long' })

const goTo = (key: string) => router.replace({ query: key === today.value ? {} : { date: key } })

function choose(id: string) {
  const next = routines.value.find((candidate) => candidate.id === id)

  if (!next || next.id === routine.value?.id) return

  if (saved.value?.items && !confirm(`Switch to ${next.name}? The changes to this day's exercises are dropped. Sets already logged are kept.`)) return

  // A draft is dropped, so the picked session takes over from it and logging carries on
  if (saved.value) setRoutine(date.value, next)
  if (workout.value) return

  picked.value = id
  started.value = true
}

const swap = (from: string, to: string) => swapExercise(date.value, session.value!, sessionItems.value, from, to)

const remove = (exerciseId: string) => removeExercise(date.value, session.value!, sessionItems.value, exerciseId)

// An exercise added to the day takes the sets and reps it has in the programme, if it's in there
function add(exerciseId: string) {
  const planned = routines.value.flatMap((candidate) => candidate.items).find((item) => item.exerciseId === exerciseId)
  const { sets, repMin, repMax } = planned ?? { sets: 3, repMin: 8, repMax: 12 }

  adding.value = false
  addExercise(date.value, session.value!, sessionItems.value, { exerciseId, sets, repMin, repMax })
}
</script>

<template>
  <header class="mb-3 flex items-center justify-between">
    <h1 class="text-lg font-semibold">Train</h1>
    <div class="flex items-center gap-2">
      <button v-if="date !== today" class="rounded-lg border border-border px-2.5 py-1 text-sm text-accent" @click="goTo(today)">Today</button>
      <RouterLink :to="{ name: 'programme' }" class="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-sm">
        <SlidersHorizontal class="size-4" /> Programme
      </RouterLink>
    </div>
  </header>

  <TrainStrip class="mb-4" :days="stripDays" :date :today @select="goTo" />

  <template v-if="!loaded || !seeded" />

  <p v-else-if="!routines.length" class="rounded-2xl bg-surface p-6 text-center text-sm text-muted">
    No sessions in the programme.
    <RouterLink :to="{ name: 'routine-new' }" class="text-accent">Add one</RouterLink> to start logging.
  </p>

  <template v-else>
    <section class="mb-3 rounded-2xl bg-surface p-4">
      <p class="text-xs text-muted">{{ formatDay(date) }}</p>

      <!-- A day still to come: what the rotation has for it -->
      <template v-if="date > today">
        <h2 class="font-medium">{{ day.status === 'upcoming' ? day.name : 'Rest day' }}</h2>
        <p v-if="day.status === 'upcoming'" class="text-sm text-muted">Planned for this day.</p>
      </template>

      <template v-else-if="workout">
        <h2 class="font-medium">{{ workout.name }}</h2>
        <p v-if="day.makesUp" class="text-sm text-accent">Makes up for {{ weekday(day.makesUp) }}'s missed session.</p>
        <p v-if="workout.finishedAt" class="text-sm text-muted">
          Finished<span v-if="minutes"> in {{ minutes }} min</span> · {{ daySets.length }} set{{ daySets.length === 1 ? '' : 's' }}
        </p>
      </template>

      <template v-else-if="day.status === 'due'">
        <h2 class="font-medium">{{ routine?.name }}</h2>
        <p class="text-sm text-muted">Today's session. Tick each set as you go.</p>
        <button v-if="freeDay && !draft" class="mt-2 text-sm text-accent" @click="moveDay(date, freeDay)">Can't make it? Move to {{ weekday(freeDay) }}</button>
      </template>

      <template v-else-if="day.status === 'moved'">
        <h2 class="font-medium">Moved to {{ day.movedTo ? weekday(day.movedTo) : 'another day' }}</h2>
        <p class="text-sm text-muted">Nothing planned here now, and it won't count as missed.</p>
        <button class="mt-2 text-sm text-accent" @click="undoMove(date)">Undo the move</button>
      </template>

      <template v-else-if="day.status === 'missed'">
        <h2 class="font-medium text-danger">Missed</h2>
        <p v-if="date >= shiftDate(today, -MAKE_UP_DAYS)" class="text-sm text-muted">
          Train on a rest day by {{ formatDay(shiftDate(date, MAKE_UP_DAYS)) }} to make it up. The session you missed is still next.
        </p>
        <p v-else class="text-sm text-muted">Too long ago to make up. The session itself was never skipped: it stayed next in line.</p>
      </template>

      <template v-else-if="day.status === 'madeUp'">
        <h2 class="font-medium">Missed, then made up</h2>
        <p class="text-sm text-muted">Made up on {{ day.madeUpOn ? formatDay(day.madeUpOn) : 'a later day' }}.</p>
      </template>

      <!-- A rest day. Today it can make up for a missed session -->
      <template v-else-if="date === today && owed">
        <h2 class="font-medium">Make up for {{ weekday(owed.date) }}</h2>
        <p class="text-sm text-muted">You missed {{ formatDay(owed.date) }}. Today is free, and {{ routine?.name }} is next.</p>
      </template>

      <template v-else>
        <h2 class="font-medium">Rest day</h2>
        <p v-if="date === today && upcoming" class="text-sm text-muted">Next: {{ upcoming.name }}, {{ formatDay(upcoming.date) }}.</p>
      </template>

      <button
        v-if="date <= today && !logging"
        class="mt-3 w-full rounded-lg py-2.5 text-sm font-medium"
        :class="date === today && owed && day.status === 'rest' ? 'bg-accent text-bg' : 'border border-border'"
        @click="started = true"
      >
        {{ date === today ? (owed && day.status === 'rest' ? 'Make it up today' : 'Train today anyway') : 'Log a session for this day' }}
      </button>
    </section>

    <template v-if="logging || date > today">
      <div v-if="logging" class="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4" aria-label="Session">
        <button
          v-for="option in routines"
          :key="option.id"
          class="shrink-0 rounded-full border px-3 py-1.5 text-sm"
          :class="routine?.id === option.id ? 'border-accent bg-accent-soft text-accent' : 'border-border'"
          :aria-pressed="routine?.id === option.id"
          @click="choose(option.id)"
        >
          {{ option.name }}
        </button>
      </div>

      <div v-if="logging && session" class="grid gap-3">
        <ExerciseCard
          v-for="item in items"
          :key="`${date}-${item.exerciseId}`"
          :date
          :routine="session"
          :item
          :exercise="exercisesById.get(item.exerciseId)"
          :logged="daySets.filter((set) => set.exerciseId === item.exerciseId)"
          :last="lastSets(sets, item.exerciseId, date)"
          :history="sets.filter((set) => set.exerciseId === item.exerciseId)"
          :taken
          @swap="swap(item.exerciseId, $event)"
          @remove="remove(item.exerciseId)"
        />

        <section v-if="adding" class="rounded-2xl bg-surface p-4">
          <ExercisePicker placeholder="Search exercises to add one" :exclude="taken" @pick="add" @cancel="adding = false" />
        </section>
        <button v-else class="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm" @click="adding = true">
          <Plus class="size-4" /> Add exercise
        </button>

        <button
          v-if="workout && !workout.finishedAt"
          class="rounded-lg bg-accent py-3 font-medium text-bg"
          @click="finishWorkout(date)"
        >
          Finish workout
        </button>
      </div>

      <!-- Looking ahead: the exercises, nothing to log yet -->
      <ul v-else-if="day.status === 'upcoming' && routine" class="divide-y divide-border rounded-2xl bg-surface px-4">
        <li v-for="item in routine.items" :key="item.exerciseId" class="flex items-baseline justify-between gap-3 py-2.5 text-sm">
          <span class="min-w-0 truncate">{{ exercisesById.get(item.exerciseId)?.name ?? 'Deleted exercise' }}</span>
          <span class="shrink-0 tabular-nums text-muted">{{ item.sets }} × {{ item.repMin === item.repMax ? item.repMax : `${item.repMin}-${item.repMax}` }}</span>
        </li>
      </ul>
    </template>
  </template>
</template>
