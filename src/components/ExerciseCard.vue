<script setup lang="ts">
import { ArrowLeftRight, Check, Info, Minus, Plus, TrendingUp, X } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'
import type { Exercise, Routine, RoutineItem, WorkoutSet } from '../lib/db'
import { fromDateKey, shiftDate, toDateKey } from '../lib/date'
import { dueFrom } from '../lib/measure'
import { bySet, formatSets, logSet, readyForMore, removeSet, weeklyAverages } from '../lib/train'
import ExercisePicker from './ExercisePicker.vue'
import LiftChart from './LiftChart.vue'

// One exercise of the day's session. Each set comes filled in from last time: tick it if that's what
// was done, or change the numbers first
const props = defineProps<{
  date: string
  routine: Pick<Routine, 'id' | 'name'>
  item: RoutineItem
  exercise?: Exercise
  // This session's sets of the exercise
  logged: WorkoutSet[]
  // The sets from the last session it was done in
  last: WorkoutSet[]
  // Every set ever logged of it, for the weekly trend
  history: WorkoutSet[]
  // Every exercise in the day's session, which a swap can't pick
  taken: string[]
}>()

const emit = defineEmits<{
  swap: [exerciseId: string]
  remove: []
}>()

const swapping = ref(false)
const showTrend = ref(false)

// How many weeks the list under the chart shows, newest first
const RECENT_WEEKS = 6

const weeks = computed(() => (showTrend.value ? weeklyAverages(props.history, !!props.exercise?.bodyweight) : []))
const thisWeek = computed(() => dueFrom(toDateKey(), 1))
// The week still under way would drag the line down with a light start, so the chart is finished weeks
const points = computed(() => weeks.value.filter((week) => week.week < thisWeek.value).map((week) => ({ date: week.week, value: week.value })))
const unit = computed(() => (props.exercise?.bodyweight ? 'reps' : 'kg'))

// Each week against the one straight before it. None for the week under way, or after a week off
const recent = computed(() =>
  weeks.value
    .map((week, index) => {
      const before = weeks.value[index - 1]
      const comparable = !!before && shiftDate(before.week, 7) === week.week && week.week < thisWeek.value

      return { ...week, change: comparable ? Math.round((week.value - before.value) * 10) / 10 : undefined }
    })
    .slice(-RECENT_WEEKS)
    .reverse(),
)

const weekOf = (key: string) =>
  key === thisWeek.value ? 'This week so far' : `Week of ${fromDateKey(key).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`

function pickSwap(exerciseId: string) {
  swapping.value = false
  emit('swap', exerciseId)
}

function remove() {
  const count = props.logged.length
  const name = props.exercise?.name ?? 'this exercise'

  if (count && !confirm(`Remove ${name} from today? The ${count} set${count === 1 ? '' : 's'} logged for it go too.`)) return

  emit('remove')
}

interface Draft {
  kg?: number
  reps?: number
}

// A second tap this soon after ticking a set is a double tap, not a change of mind
const DOUBLE_TAP_MS = 600

// Numbers changed before the set is ticked
const drafts = reactive(new Map<number, Draft>())
const tickedAt = new Map<number, number>()
const added = ref(0)

const bodyweight = computed(() => !!props.exercise?.bodyweight)

const target = computed(() => {
  const { sets, repMin, repMax } = props.item

  if (!repMax) return undefined

  return `${sets} × ${repMin === repMax ? repMax : `${repMin}-${repMax}`}${props.exercise?.perSide ? ' per side' : ''}`
})

const rows = computed(() => {
  const count = Math.max(props.item.sets, added.value, ...props.logged.map((set) => set.set))

  return Array.from({ length: count }, (_, index) => {
    const number = index + 1
    const done = props.logged.find((set) => set.set === number)

    if (done) return { number, done, kg: done.kg, reps: done.reps }

    // The weight follows the set just done, in case it changed today. Reps follow the same set last time
    const earlier = props.logged.filter((set) => set.set < number).sort(bySet).at(-1)
    const before = props.last.find((set) => set.set === number) ?? props.last.at(-1)
    const draft = drafts.get(number)

    return {
      number,
      done,
      kg: draft?.kg ?? earlier?.kg ?? before?.kg,
      reps: draft?.reps ?? before?.reps ?? earlier?.reps ?? (props.item.repMin || 1),
    }
  })
})

type Row = (typeof rows.value)[number]

const complete = computed(() => props.logged.length >= props.item.sets)
const loggable = (row: Row) => row.reps > 0 && (bodyweight.value || (row.kg !== undefined && row.kg >= 0))

const save = (row: Row, values: Draft) =>
  logSet(props.date, props.routine, props.item.exerciseId, row.number, {
    kg: bodyweight.value ? undefined : (values.kg ?? row.kg),
    reps: values.reps ?? row.reps,
  })

// A ticked set saves the change straight away. An unticked one just remembers it
function change(row: Row, values: Draft) {
  if (row.done) save(row, values)
  else drafts.set(row.number, { ...drafts.get(row.number), ...values })
}

function changeKg(row: Row, event: Event) {
  const input = event.target as HTMLInputElement
  const kg = input.value === '' ? NaN : Number(input.value)

  if (Number.isFinite(kg) && kg >= 0) return change(row, { kg })

  // Not a weight. An unticked set forgets it; a ticked one keeps what it had
  if (row.done) input.value = String(row.kg ?? '')
  else drafts.set(row.number, { ...drafts.get(row.number), kg: undefined })
}

function toggle(row: Row) {
  if (row.done) {
    if (Date.now() - (tickedAt.get(row.number) ?? 0) < DOUBLE_TAP_MS) return

    // Unticking keeps the numbers, so a set ticked by mistake doesn't have to be entered again
    drafts.set(row.number, { kg: row.done.kg, reps: row.done.reps })

    return removeSet(row.done)
  }

  if (loggable(row)) {
    tickedAt.set(row.number, Date.now())
    drafts.delete(row.number)
    save(row, {})
  }
}
</script>

<template>
  <section class="rounded-2xl bg-surface p-4">
    <header class="mb-2 flex items-start justify-between gap-3">
      <div class="min-w-0">
        <RouterLink :to="{ name: 'exercise', params: { id: item.exerciseId } }" class="font-medium">
          {{ exercise?.name ?? 'Deleted exercise' }}
        </RouterLink>
        <p class="text-xs text-muted">
          <span v-if="target" class="tabular-nums">{{ target }}</span>
          <span v-if="target && last.length"> · </span>
          <span v-if="last.length" class="tabular-nums">last {{ formatSets(last) }}</span>
          <span v-else-if="target"> · first time</span>
        </p>
      </div>
      <div class="-mt-1.5 -mr-2 flex shrink-0 items-center">
        <Check v-if="complete" class="mr-1 size-5 text-accent" aria-label="All sets done" />
        <button
          type="button"
          class="p-2"
          :class="showTrend ? 'text-accent' : 'text-muted'"
          :aria-pressed="showTrend"
          aria-label="Weekly trend"
          @click="showTrend = !showTrend"
        >
          <Info class="size-4" />
        </button>
        <button type="button" class="p-2" :class="swapping ? 'text-accent' : 'text-muted'" :aria-pressed="swapping" aria-label="Swap for another exercise" @click="swapping = !swapping">
          <ArrowLeftRight class="size-4" />
        </button>
        <button type="button" class="p-2 text-muted" aria-label="Remove from today" @click="remove">
          <X class="size-4" />
        </button>
      </div>
    </header>

    <div v-if="showTrend" class="mb-3 rounded-lg bg-bg p-3">
      <p class="mb-2 text-xs text-muted">Average {{ bodyweight ? 'reps' : 'weight' }} per set, by week</p>

      <template v-if="weeks.length">
        <LiftChart v-if="points.length > 1" class="mb-2" :points :unit label="Average per set, by week" />

        <ul class="grid gap-1 text-sm">
          <li v-for="week in recent" :key="week.week" class="flex items-baseline justify-between gap-3">
            <span class="text-muted">{{ weekOf(week.week) }}</span>
            <span class="tabular-nums">
              {{ week.value }} {{ unit }}
              <span v-if="week.change" :class="week.change > 0 ? 'text-accent' : 'text-muted'">{{ week.change > 0 ? '+' : '' }}{{ week.change }}</span>
              <span class="text-xs text-muted"> · {{ week.sets }} set{{ week.sets === 1 ? '' : 's' }}</span>
            </span>
          </li>
        </ul>
        <p v-if="points.length < 2" class="mt-2 text-xs text-muted">The chart starts once two full weeks are logged.</p>
      </template>
      <p v-else class="text-sm text-muted">Nothing logged yet.</p>
    </div>

    <ExercisePicker
      v-if="swapping"
      class="mb-3"
      :placeholder="`Swap ${exercise?.name ?? 'exercise'} for…`"
      :exclude="taken"
      @pick="pickSwap"
      @cancel="swapping = false"
    />

    <p v-if="!complete && !bodyweight && readyForMore(item, last)" class="mb-2 flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs text-accent">
      <TrendingUp class="size-3.5 shrink-0" /> Top of the range on every set last time. Add weight.
    </p>

    <ul class="grid gap-2">
      <li v-for="row in rows" :key="row.number" class="flex items-center gap-2">
        <span class="w-4 text-center text-sm tabular-nums text-muted" :aria-label="`Set ${row.number}`">{{ row.number }}</span>

        <label v-if="!bodyweight" class="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted">
          <input
            :value="row.kg"
            type="number"
            inputmode="decimal"
            step="any"
            min="0"
            placeholder="kg"
            class="tabular-nums text-text"
            :aria-label="`Set ${row.number} weight in kg`"
            @change="changeKg(row, $event)"
          />
          kg
        </label>
        <span v-else class="flex-1 text-sm text-muted">Bodyweight</span>

        <div class="flex shrink-0 items-center rounded-full border border-border">
          <button type="button" class="p-2 disabled:opacity-30" :disabled="row.reps <= 1" :aria-label="`Set ${row.number}, one rep fewer`" @click="change(row, { reps: row.reps - 1 })">
            <Minus class="size-4" />
          </button>
          <span class="min-w-7 text-center text-sm font-medium tabular-nums" aria-live="polite">{{ row.reps }}</span>
          <button type="button" class="p-2" :aria-label="`Set ${row.number}, one rep more`" @click="change(row, { reps: row.reps + 1 })">
            <Plus class="size-4" />
          </button>
        </div>

        <button
          type="button"
          class="shrink-0 rounded-full border p-2 disabled:opacity-30"
          :class="row.done ? 'border-accent bg-accent text-bg' : 'border-border text-muted'"
          :disabled="!row.done && !loggable(row)"
          :aria-pressed="!!row.done"
          :aria-label="row.done ? `Set ${row.number} done. Tap to undo` : `Mark set ${row.number} done`"
          @click="toggle(row)"
        >
          <Check class="size-4" />
        </button>
      </li>
    </ul>

    <button type="button" class="mt-2 flex items-center gap-1 text-xs text-muted" @click="added = rows.length + 1">
      <Plus class="size-3.5" /> Extra set
    </button>
  </section>
</template>
