import Dexie, { type EntityTable } from 'dexie'
import type { Profile } from './targets'

export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

// Vitamins and minerals, where the label or Open Food Facts has them. Most foods won't
export interface Micros {
  ironMg?: number
  vitaminCMg?: number
  vitaminDUg?: number
}

// Every row carries these so Phase 4 sync can push "changed since" and propagate deletes
interface Syncable {
  id: string
  updatedAt: number
  deletedAt?: number
}

export interface Food extends Syncable {
  name: string
  brand?: string
  barcode?: string
  per100g: Macros
  // Also per 100g
  micros?: Micros
  // Alcohol by volume, in percent, for drinks. Their serving size is the pour in ml
  abv?: number
  servingGrams?: number
  source: 'off' | 'manual'
}

export interface Meal extends Syncable {
  name: string
  // How many servings the whole recipe makes. Logging adds one of them
  servings: number
  items: { foodId: string; grams: number }[]
}

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack'

// A logged meal's foods at the amounts eaten, so analytics can still see what was in it
export interface EntryItem {
  foodId: string
  name: string
  grams: number
  macros: Macros
}

export interface Entry extends Syncable {
  date: string
  slot: Slot
  foodId?: string
  mealId?: string
  name: string
  // Servings eaten. Adjusting it on the day rescales this entry only, never the food or meal
  servings?: number
  grams?: number
  // Snapshot at log time, so editing a food never rewrites history
  macros: Macros
  micros?: Micros
  // Grams of pure alcohol in what was drunk
  alcoholG?: number
  items?: EntryItem[]
  // Keeps the day's order stable when an entry is edited later
  loggedAt?: number
}

export interface Weight extends Syncable {
  date: string
  kg: number
}

// Round the navel, first thing in the morning, on the weekly measure day
export interface Waist extends Syncable {
  date: string
  cm: number
}

// A progress photo's details. The image is in `photoData` under the same id, so listing photos or
// syncing "changed since" rows never loads the pixels
export interface Photo extends Syncable {
  date: string
  width: number
  height: number
  bytes: number
}

// Local only: sync will upload the image on its own, never inside a row. Photos are never edited, so
// there's nothing to version. Stored as a buffer because Safari has a history of losing Blobs in IndexedDB
export interface PhotoData {
  id: string
  type: string
  data: ArrayBuffer
}

export type Level = 1 | 2 | 3

// How the day went, one row per date. Sleep is the night before, kept as the two clock times
export interface Checkin extends Syncable {
  date: string
  mood?: Level
  energy?: Level
  // 3 is very sore
  soreness?: Level
  sleepFrom?: string
  sleepTo?: string
  sunlightMin?: number
  // Set by the dev seeder. Check-in ids are the date, so this is how sample rows are told apart
  sample?: boolean
}

export interface Water extends Syncable {
  date: string
  ml: number
}

export interface Settings extends Syncable {
  // The manual numbers: `kcal` unless `autoCalories` is on, the macros only when `split` is manual
  targets: Macros
  // Work the calories out each day from `profile` and that day's weight
  autoCalories?: boolean
  // Auto (the default) derives the macros from calories and the current weight trend
  split?: 'auto' | 'manual'
  highProtein?: boolean
  waterMl: number
  profile?: Profile
  // The gym days, and every change to them. Unset means DEFAULT_TRAIN_DAYS all along
  trainSchedule?: TrainDays[]
  // The weekday the waist measurement and progress photo are asked for, 0 being Sunday. Unset means
  // DEFAULT_MEASURE_DAY
  measureDay?: number
}

// The weekdays training is planned for from `from` onwards, 0 being Sunday. Dated, so adding a day
// doesn't turn every one of them in the past into a missed session
export interface TrainDays {
  from: string
  days: number[]
}

// The target settings from `date` onwards. Past days keep the targets they had, so raising calories
// today never makes last month look like undershooting
export interface TargetChange extends Syncable {
  date: string
  targets: Macros
  autoCalories?: boolean
  split?: 'auto' | 'manual'
  highProtein?: boolean
  profile?: Profile
}

export interface Exercise extends Syncable {
  name: string
  // Each arm or leg works on its own, so reps are per side
  perSide?: boolean
  // Nothing to load, so only reps are logged
  bodyweight?: boolean
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
}

// One session of the programme. Sessions are done in `order`, whichever day they land on
export interface Routine extends Syncable {
  name: string
  order: number
  items: RoutineItem[]
}

// One per day, created by the first set logged and removed with the last. A day whose exercises were
// changed before anything was logged is kept as a draft, which doesn't count as trained
export interface Workout extends Syncable {
  date: string
  routineId: string
  // Snapshot, so history still reads properly after a routine is renamed or deleted
  name: string
  // The day's own exercises, once one was swapped, removed or added. Unset means the session's
  items?: RoutineItem[]
  draft?: boolean
  startedAt: number
  finishedAt?: number
  // Set by the dev seeder. Workout and set ids come from the date, so this is how sample rows are told apart
  sample?: boolean
}

export interface WorkoutSet extends Syncable {
  workoutId: string
  exerciseId: string
  date: string
  // Position within the exercise, from 1
  set: number
  // Plates added on a plate-loaded machine, not counting the machine itself. Unset for bodyweight
  kg?: number
  reps: number
  sample?: boolean
}

// A planned session pushed from `date` to `to`, so `date` doesn't count as missed
export interface Move extends Syncable {
  date: string
  to: string
}

export const SETTINGS_ID = 'settings'

// Monday, Tuesday, Thursday, Friday
export const DEFAULT_TRAIN_DAYS = [1, 2, 4, 5]

// Monday
export const DEFAULT_MEASURE_DAY = 1

export const DEFAULT_SETTINGS: Settings = {
  id: SETTINGS_ID,
  updatedAt: 0,
  targets: { kcal: 2400, protein: 150, carbs: 300, fat: 67 },
  waterMl: 2500,
}

export const db = new Dexie('calorie-tracker') as Dexie & {
  foods: EntityTable<Food, 'id'>
  meals: EntityTable<Meal, 'id'>
  entries: EntityTable<Entry, 'id'>
  weights: EntityTable<Weight, 'id'>
  water: EntityTable<Water, 'id'>
  settings: EntityTable<Settings, 'id'>
  targetHistory: EntityTable<TargetChange, 'id'>
  checkins: EntityTable<Checkin, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  routines: EntityTable<Routine, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<WorkoutSet, 'id'>
  moves: EntityTable<Move, 'id'>
  waists: EntityTable<Waist, 'id'>
  photos: EntityTable<Photo, 'id'>
  photoData: EntityTable<PhotoData, 'id'>
}

const STORES = {
  foods: 'id, barcode, name, updatedAt',
  meals: 'id, updatedAt',
  entries: 'id, date, foodId, updatedAt',
  weights: 'id, date, updatedAt',
  water: 'id, date, updatedAt',
  settings: 'id',
}

db.version(1).stores(STORES)

// Meals gained a serving count. Existing ones were logged whole, so they make one serving
db.version(2)
  .stores(STORES)
  .upgrade((tx) =>
    tx
      .table('meals')
      .toCollection()
      .modify((meal) => {
        meal.servings ??= 1
      }),
  )

db.version(3).stores({ ...STORES, targetHistory: 'id, date, updatedAt' })

db.version(4).stores({ ...STORES, targetHistory: 'id, date, updatedAt', checkins: 'id, date, updatedAt' })

// Training. The default programme is seeded by `ensureProgramme` the first time Train opens
db.version(5).stores({
  ...STORES,
  targetHistory: 'id, date, updatedAt',
  checkins: 'id, date, updatedAt',
  exercises: 'id, updatedAt',
  routines: 'id, updatedAt',
  workouts: 'id, date, updatedAt',
  sets: 'id, workoutId, exerciseId, date, updatedAt',
  moves: 'id, date, updatedAt',
})

// Waist and progress photos. Only the new tables are listed: Dexie carries the rest over
db.version(6).stores({ waists: 'id, date, updatedAt', photos: 'id, date, updatedAt', photoData: 'id' })

export const newId = () => crypto.randomUUID()

export const isLive = (row: Syncable) => !row.deletedAt

export function tombstone() {
  const now = Date.now()

  return { deletedAt: now, updatedAt: now }
}
