import { computed } from 'vue'
import { db, isLive, type Routine } from '../lib/db'
import { byOrder } from '../lib/train'
import { useLiveQuery } from './useLiveQuery'
import { useSettings } from './useSettings'

// The programme and everything logged against it, shared by the Train screens
export function useTrain() {
  const settings = useSettings()

  const stored = useLiveQuery<Routine[] | undefined>(async () => (await db.routines.filter(isLive).toArray()).sort(byOrder), undefined)
  const routines = computed(() => stored.value ?? [])
  // False until the first read comes back, so an empty programme can be told from one still loading
  const loaded = computed(() => !!stored.value)
  // Deleted exercises stay in the lookup, so old workouts can still name what was done
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const allWorkouts = useLiveQuery(() => db.workouts.filter(isLive).toArray(), [])
  // Days trained. Drafts are days whose exercises were changed with nothing logged yet
  const workouts = computed(() => allWorkouts.value.filter((workout) => !workout.draft))
  const drafts = computed(() => allWorkouts.value.filter((workout) => !!workout.draft))
  const moves = useLiveQuery(() => db.moves.filter(isLive).toArray(), [])

  const exercisesById = computed(() => new Map(exercises.value.map((exercise) => [exercise.id, exercise])))
  const schedule = computed(() => settings.value.trainSchedule)

  return { routines, loaded, exercises, exercisesById, workouts, drafts, moves, schedule }
}
