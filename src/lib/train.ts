import { dayRange, fromDateKey, shiftDate } from './date'
import { dueFrom } from './measure'
import {
  db,
  DEFAULT_SETTINGS,
  DEFAULT_TRAIN_DAYS,
  isLive,
  SETTINGS_ID,
  tombstone,
  type Move,
  type Routine,
  type RoutineItem,
  type TrainDays,
  type Workout,
  type WorkoutSet,
} from './db'

// How long a missed session can still be made up. After that it stays missed and stops asking
export const MAKE_UP_DAYS = 7

export type DayStatus = 'done' | 'due' | 'upcoming' | 'missed' | 'madeUp' | 'moved' | 'rest'

export interface PlanDay {
  date: string
  status: DayStatus
  // The session that was done, or the one the rotation has lined up
  name?: string
  routineId?: string
  // On a done day: the missed day this session made up for
  makesUp?: string
  // On a made-up day: when it was made up
  madeUpOn?: string
  // On a moved day: where the session went
  movedTo?: string
}

// Sorts before every real date, so it covers the days before the first recorded change
const BEGINNING = '0000-00-00'

// The training weekdays that applied on a day
export const trainDaysOn = (schedule: TrainDays[] | undefined, date: string) =>
  schedule?.findLast((change) => change.from <= date)?.days ?? schedule?.[0]?.days ?? DEFAULT_TRAIN_DAYS

export interface PlanInput {
  schedule?: TrainDays[]
  moves: Move[]
  workouts: Workout[]
  routines: Routine[]
  today: string
}

export const byOrder = (a: Routine, b: Routine) => a.order - b.order || a.name.localeCompare(b.name)

// Whether a session is planned for a day: a training weekday that wasn't moved away, or a day one was
// moved to. A session moved on again leaves the day in between free
export function planner({ schedule, moves }: Pick<PlanInput, 'schedule' | 'moves'>) {
  const movedFrom = new Set(moves.map((move) => move.date))
  const movedTo = new Set(moves.map((move) => move.to).filter((date) => !movedFrom.has(date)))

  return (date: string) =>
    movedTo.has(date) || (trainDaysOn(schedule, date).includes(fromDateKey(date).getDay()) && !movedFrom.has(date))
}

// Where the rotation stands after a run of workouts, oldest first. A workout whose session has since
// been deleted leaves it where it was
function rotationAfter(workouts: Workout[], rotation: Routine[], from = 0) {
  return workouts.reduce((next, workout) => {
    const index = rotation.findIndex((routine) => routine.id === workout.routineId)

    return index < 0 ? next : (index + 1) % rotation.length
  }, from)
}

// Every day from the first workout to `until`, and how it went or what's planned.
//
// Sessions rotate by completion, not by calendar: a missed day never skips a session, the same one is
// simply still next. A missed day is made up by training on a day that had nothing planned, within
// MAKE_UP_DAYS. It still shows as missed, with the day it was made up on
export function buildPlan(input: PlanInput, until: string): PlanDay[] {
  const { moves, workouts, today } = input
  const planned = planner(input)
  const done = new Map(workouts.map((workout) => [workout.date, workout]))
  const movedTo = new Map(moves.map((move) => [move.date, move.to]))
  const rotation = [...input.routines].sort(byOrder)
  // Nothing counts as missed before the first session ever logged
  const first = workouts.reduce((earliest, workout) => (workout.date < earliest ? workout.date : earliest), today)

  const days: PlanDay[] = []
  const owed: PlanDay[] = []
  let next = 0

  for (const date of dayRange(first, until)) {
    const workout = done.get(date)

    if (workout) {
      const day: PlanDay = { date, status: 'done', name: workout.name, routineId: workout.routineId }
      const missed = planned(date) ? undefined : owed.find((candidate) => candidate.date >= shiftDate(date, -MAKE_UP_DAYS))

      if (missed) {
        missed.status = 'madeUp'
        missed.madeUpOn = date
        day.makesUp = missed.date
        owed.splice(owed.indexOf(missed), 1)
      }

      next = rotationAfter([workout], rotation, next)
      days.push(day)
    } else if (!planned(date)) {
      days.push(movedTo.has(date) ? { date, status: 'moved', movedTo: movedTo.get(date) } : { date, status: 'rest' })
    } else if (date < today) {
      const day: PlanDay = { date, status: 'missed' }

      owed.push(day)
      days.push(day)
    } else {
      const routine = rotation[next]

      days.push({ date, status: date === today ? 'due' : 'upcoming', name: routine?.name, routineId: routine?.id })

      if (rotation.length) next = (next + 1) % rotation.length
    }
  }

  return days
}

// The oldest missed day that training today would still make up for
export const owedOn = (plan: PlanDay[], today: string) =>
  plan.find((day) => day.status === 'missed' && day.date >= shiftDate(today, -MAKE_UP_DAYS))

// The session the rotation has next for someone training on `date`
export function routineFor(date: string, workouts: Workout[], routines: Routine[]): Routine | undefined {
  const rotation = [...routines].sort(byOrder)
  const earlier = workouts.filter((workout) => workout.date < date).sort((a, b) => a.date.localeCompare(b.date))

  return rotation[rotationAfter(earlier, rotation)]
}

// The first day after `date` with nothing planned and nothing logged, to push a session to
export function nextFreeDay(date: string, input: Pick<PlanInput, 'schedule' | 'moves' | 'workouts'>): string | undefined {
  const planned = planner(input)
  const trained = new Set(input.workouts.map((workout) => workout.date))

  return dayRange(shiftDate(date, 1), shiftDate(date, 7)).find((day) => !planned(day) && !trained.has(day))
}

// "Anterior 1" to "A1", for the day strip
export const shortName = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (/^\d+$/.test(word) ? word : word[0].toUpperCase()))
    .join('')
    .slice(0, 3)

export const bySet = (a: WorkoutSet, b: WorkoutSet) => a.set - b.set

// The sets from the most recent session of an exercise before `date`
export function lastSets(sets: WorkoutSet[], exerciseId: string, date: string): WorkoutSet[] {
  const earlier = sets.filter((set) => set.exerciseId === exerciseId && set.date < date)
  const latest = earlier.reduce((max, set) => (set.date > max ? set.date : max), '')

  return earlier.filter((set) => set.date === latest).sort(bySet)
}

// Every planned set reached the top of the rep range, so the weight can go up
export const readyForMore = (item: RoutineItem, last: WorkoutSet[]) =>
  item.sets > 0 && last.length >= item.sets && last.every((set) => set.reps >= item.repMax)

const formatKg = (kg: number) => String(Math.round(kg * 100) / 100)

// "60 kg × 10, 9, 8", or "60 kg × 10 · 65 kg × 8" when the weight changed between sets
export function formatSets(sets: WorkoutSet[]): string {
  const groups: { kg?: number; reps: number[] }[] = []

  for (const set of [...sets].sort(bySet)) {
    const group = groups.at(-1)

    if (group && group.kg === set.kg) group.reps.push(set.reps)
    else groups.push({ kg: set.kg, reps: [set.reps] })
  }

  return groups.map((group) => (group.kg === undefined ? `${group.reps.join(', ')} reps` : `${formatKg(group.kg)} kg × ${group.reps.join(', ')}`)).join(' · ')
}

// The heaviest set of a session, and the most reps at that weight. Bodyweight work compares reps alone
export function topSet(sets: WorkoutSet[]): WorkoutSet | undefined {
  return sets.reduce<WorkoutSet | undefined>((best, set) => {
    if (!best) return set

    const [kg, bestKg] = [set.kg ?? 0, best.kg ?? 0]

    return kg > bestKg || (kg === bestKg && set.reps > best.reps) ? set : best
  }, undefined)
}

// The mean per set for each Monday-to-Sunday week, oldest first: weight, or reps for bodyweight work
export function weeklyAverages(sets: WorkoutSet[], bodyweight: boolean): { week: string; value: number; sets: number }[] {
  const weeks = new Map<string, number[]>()

  for (const set of sets) {
    const value = bodyweight ? set.reps : set.kg

    if (value === undefined) continue

    const week = dueFrom(set.date, 1)

    weeks.set(week, [...(weeks.get(week) ?? []), value])
  }

  return [...weeks]
    .map(([week, values]) => ({ week, value: Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10, sets: values.length }))
    .sort((a, b) => a.week.localeCompare(b.week))
}

type Session = Pick<Routine, 'id' | 'name'>

export const workoutId = (date: string) => `workout-${date}`

const setId = (date: string, exerciseId: string, set: number) => `set-${date}-${exerciseId}-${set}`

// Ids are built from the day, exercise and set number, so a double tap rewrites the same row. The day's
// workout is created by its first set
export function logSet(date: string, routine: Session, exerciseId: string, set: number, values: { kg?: number; reps: number }) {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    const now = Date.now()
    const id = workoutId(date)
    const workout = await db.workouts.get(id)

    if (!workout || !isLive(workout)) {
      await db.workouts.put({ id, date, routineId: routine.id, name: routine.name, startedAt: now, updatedAt: now })
    } else if (workout.sample || workout.draft) {
      // A real set makes it a real workout, which "Remove sample" must leave alone. A draft starts now
      await db.workouts.update(id, {
        sample: undefined,
        draft: undefined,
        startedAt: workout.draft ? now : workout.startedAt,
        updatedAt: now,
      })
    }

    await db.sets.put({ id: setId(date, exerciseId, set), workoutId: id, exerciseId, date, set, ...values, updatedAt: now })
  })
}

// After the last set goes, a day with exercises of its own goes back to being a draft so the changes
// stay. Otherwise the workout goes too
async function settle(id: string) {
  const left = await db.sets.where('workoutId').equals(id).filter(isLive).count()

  if (left) return

  const workout = await db.workouts.get(id)

  if (workout?.items) await db.workouts.update(id, { draft: true, finishedAt: undefined, updatedAt: Date.now() })
  else await db.workouts.update(id, tombstone())
}

// Removing the last set removes the workout, so an accidental tap doesn't leave the day marked as trained
export function removeSet(set: WorkoutSet) {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.update(set.id, tombstone())
    await settle(set.workoutId)
  })
}

// Picking a session fills the day with its exercises, dropping any changes made to the day. A draft
// has nothing logged, so it simply goes
export function setRoutine(date: string, routine: Routine) {
  const id = workoutId(date)

  return db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(id)

    if (!workout || !isLive(workout)) return
    if (workout.draft) return db.workouts.update(id, tombstone())

    await db.workouts.update(id, { routineId: routine.id, name: routine.name, items: undefined, updatedAt: Date.now() })
  })
}

// The day's exercises as stored now: its own list, else the session's. Read inside each change's
// transaction, so two quick edits build on each other instead of the second undoing the first. Plain
// copies, ready to write back
async function currentItems(date: string, sessionItems: RoutineItem[]): Promise<RoutineItem[]> {
  const workout = await db.workouts.get(workoutId(date))
  const items = (workout && isLive(workout) && workout.items) || sessionItems

  return items.map(({ exerciseId, sets, repMin, repMax }) => ({ exerciseId, sets, repMin, repMax }))
}

// Stores the day's own list of exercises, starting a draft if nothing is logged yet
async function saveItems(date: string, session: Session, items: RoutineItem[]) {
  const id = workoutId(date)
  const workout = await db.workouts.get(id)
  const now = Date.now()

  if (!workout || !isLive(workout)) {
    await db.workouts.put({ id, date, routineId: session.id, name: session.name, items, draft: true, startedAt: now, updatedAt: now })
  } else {
    await db.workouts.update(id, { items, sample: undefined, updatedAt: now })
  }
}

// The day's sets of an exercise, in order
const loggedOn = (date: string, exerciseId: string) =>
  db.sets
    .where('workoutId')
    .equals(workoutId(date))
    .filter((set) => isLive(set) && set.exerciseId === exerciseId)
    .toArray()
    .then((sets) => sets.sort(bySet))

// Puts another exercise in one's place for the day. Sets already logged move with it, so a set logged
// against the wrong exercise can be put right. An exercise only logged, not in the list, just has its
// sets moved
export function swapExercise(date: string, session: Session, sessionItems: RoutineItem[], from: string, to: string) {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    const items = await currentItems(date, sessionItems)
    const moving = await loggedOn(date, from)
    const after = Math.max(0, ...(await loggedOn(date, to)).map((set) => set.set))
    const now = Date.now()

    if (items.some((item) => item.exerciseId === to)) return

    if (items.some((item) => item.exerciseId === from)) {
      await saveItems(
        date,
        session,
        items.map((item) => (item.exerciseId === from ? { ...item, exerciseId: to } : item)),
      )
    }

    for (const [offset, set] of moving.entries()) {
      const number = after + offset + 1

      await db.sets.update(set.id, tombstone())
      // Moved by hand, so no longer sample data for "Remove sample" to clear
      await db.sets.put({ ...set, id: setId(date, to, number), exerciseId: to, set: number, sample: undefined, updatedAt: now })
    }
  })
}

// Drops an exercise from the day, along with any sets logged for it
export function removeExercise(date: string, session: Session, sessionItems: RoutineItem[], exerciseId: string) {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    const items = await currentItems(date, sessionItems)
    const logged = await loggedOn(date, exerciseId)

    if (items.some((item) => item.exerciseId === exerciseId)) {
      await saveItems(
        date,
        session,
        items.filter((item) => item.exerciseId !== exerciseId),
      )
    }

    if (!logged.length) return

    await db.sets.bulkUpdate(logged.map((set) => ({ key: set.id, changes: tombstone() })))
    await settle(workoutId(date))
  })
}

export function addExercise(date: string, session: Session, sessionItems: RoutineItem[], item: RoutineItem) {
  return db.transaction('rw', db.workouts, async () => {
    const items = await currentItems(date, sessionItems)

    if (!items.some((other) => other.exerciseId === item.exerciseId)) await saveItems(date, session, [...items, item])
  })
}

export function finishWorkout(date: string) {
  const now = Date.now()

  return db.workouts.update(workoutId(date), { finishedAt: now, updatedAt: now })
}

const moveId = (date: string) => `move-${date}`

export const moveDay = (date: string, to: string) => db.moves.put({ id: moveId(date), date, to, updatedAt: Date.now() })

export const undoMove = (date: string) => db.moves.update(moveId(date), tombstone())

// Adds or drops a training weekday from `today` on. Days already gone keep the plan they had, so the
// change can't turn past rest days into missed sessions. Read and written in one transaction, so two
// quick taps both land. Training days are no part of the calorie targets, hence not `saveSettings`
export function toggleTrainDay(day: number, today: string) {
  return db.transaction('rw', db.settings, async () => {
    const settings = (await db.settings.get(SETTINGS_ID)) ?? DEFAULT_SETTINGS
    const schedule = settings.trainSchedule ?? [{ from: BEGINNING, days: DEFAULT_TRAIN_DAYS }]
    const current = trainDaysOn(schedule, today)
    const days = (current.includes(day) ? current.filter((other) => other !== day) : [...current, day]).sort((a, b) => a - b)

    await db.settings.put({
      ...settings,
      // One change per day, so fiddling with the toggles leaves a single row
      trainSchedule: [...schedule.filter((change) => change.from !== today), { from: today, days }],
      updatedAt: Date.now(),
    })
  })
}
