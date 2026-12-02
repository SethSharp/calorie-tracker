// Sample data for looking at the charts during development. Loaded only by the dev build.
// Every row's id starts with SEED_PREFIX, so it can be removed again without touching real data
import { alcoholGrams, standardDrinks } from './alcohol'
import { fromDateKey, shiftDate, toDateKey } from './date'
import {
  db,
  DEFAULT_TRAIN_DAYS,
  isLive,
  type Checkin,
  type Entry,
  type Food,
  type Level,
  type Macros,
  type Meal,
  type Micros,
  type Slot,
  type Waist,
  type Water,
  type Weight,
  type Workout,
  type WorkoutSet,
} from './db'
import { servingGrams } from './log'
import { portions } from './meals'
import { scaleMicros, sumMicros } from './micros'
import { scale, sum } from './nutrition'
import { ensureProgramme } from './programme'
import { byOrder, workoutId } from './train'

const SEED_PREFIX = 'seed-'
const DAYS = 25

type FoodSeed = [key: string, name: string, servingGrams: number, per100g: Macros, barcode?: string]

// Per 100g, for the whole foods where the figures are well known
const MICROS: Record<string, Micros> = {
  oats: { ironMg: 4.3 },
  eggs: { ironMg: 1.8, vitaminDUg: 2 },
  mince: { ironMg: 2.6 },
  chicken: { ironMg: 0.7 },
  bread: { ironMg: 2.5 },
  almonds: { ironMg: 3.7 },
  banana: { ironMg: 0.3, vitaminCMg: 8.7 },
  broccoli: { ironMg: 0.7, vitaminCMg: 89 },
}

const FOODS: FoodSeed[] = [
  ['chicken', 'Chicken breast', 150, { kcal: 165, protein: 31, carbs: 0, fat: 3.6 }],
  ['rice', 'White rice, cooked', 200, { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 }],
  ['oil', 'Olive oil', 10, { kcal: 884, protein: 0, carbs: 0, fat: 100 }],
  ['yoghurt', 'Greek yoghurt', 170, { kcal: 97, protein: 9, carbs: 3.6, fat: 5 }],
  ['oats', 'Rolled oats', 50, { kcal: 379, protein: 13, carbs: 60, fat: 7 }],
  ['banana', 'Banana', 120, { kcal: 89, protein: 1.1, carbs: 23, fat: 0.3 }],
  ['eggs', 'Eggs', 100, { kcal: 143, protein: 13, carbs: 0.7, fat: 9.5 }],
  ['bread', 'Wholemeal bread', 70, { kcal: 247, protein: 13, carbs: 41, fat: 3.4 }],
  ['mince', 'Lean beef mince', 150, { kcal: 176, protein: 20, carbs: 0, fat: 10 }],
  ['pasta', 'Pasta, cooked', 200, { kcal: 158, protein: 5.8, carbs: 31, fat: 0.9 }],
  ['broccoli', 'Broccoli', 100, { kcal: 34, protein: 2.8, carbs: 7, fat: 0.4 }],
  ['almonds', 'Almonds', 30, { kcal: 579, protein: 21, carbs: 22, fat: 50 }],
  ['whey', 'Whey protein', 30, { kcal: 400, protein: 80, carbs: 8, fat: 6 }, '0000000000017'],
  ['bar', 'Protein bar', 60, { kcal: 380, protein: 30, carbs: 35, fat: 12 }, '0000000000024'],
  ['ale', 'Craft pale ale 6.5%', 375, { kcal: 52, protein: 0.5, carbs: 4.2, fat: 0 }, '0000000000031'],
  ['zero', 'Zero beer 0.4%', 375, { kcal: 21, protein: 0.3, carbs: 4.6, fat: 0 }, '0000000000048'],
]

// Percent alcohol by volume
const ABV: Record<string, number> = { ale: 6.5, zero: 0.4 }

const MEALS: [key: string, name: string, servings: number, items: [food: string, grams: number][]][] = [
  ['bowl', 'Chicken rice bowl', 2, [['chicken', 300], ['rice', 400], ['broccoli', 200], ['oil', 20]]],
  ['bolognese', 'Spaghetti bolognese', 4, [['mince', 500], ['pasta', 800], ['oil', 20]]],
]

// A day is a list of [slot, food or meal key, servings]
type Plate = [slot: Slot, key: string, servings: number]

const BREAKFASTS: Plate[][] = [
  [['breakfast', 'oats', 1.5], ['breakfast', 'banana', 1], ['breakfast', 'yoghurt', 1]],
  [['breakfast', 'eggs', 1.5], ['breakfast', 'bread', 1]],
  [['breakfast', 'yoghurt', 1.5], ['breakfast', 'oats', 1], ['breakfast', 'almonds', 0.5]],
]

const LUNCHES: Plate[][] = [
  [['lunch', 'bowl', 1]],
  [['lunch', 'bread', 1.5], ['lunch', 'eggs', 1], ['lunch', 'banana', 1]],
  [['lunch', 'bolognese', 1]],
]

const DINNERS: Plate[][] = [
  [['dinner', 'bolognese', 1.5]],
  [['dinner', 'bowl', 1], ['dinner', 'bread', 1]],
  [['dinner', 'chicken', 1.5], ['dinner', 'rice', 1.5], ['dinner', 'broccoli', 1.5], ['dinner', 'oil', 1]],
  [['dinner', 'bolognese', 0.5], ['dinner', 'broccoli', 1]],
]

const SNACKS: Plate[][] = [
  [['snack', 'whey', 1]],
  [['snack', 'bar', 1], ['snack', 'banana', 1]],
  [['snack', 'almonds', 1], ['snack', 'whey', 1]],
  [],
]

// Seeded generator (mulberry32) so the sample looks the same on every run
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export async function seedSampleData() {
  const next = random(25)
  const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)]
  const now = Date.now()
  const today = toDateKey()

  const foods = new Map<string, Food>(
    FOODS.map(([key, name, grams, per100g, barcode]) => [
      key,
      { id: SEED_PREFIX + key, name, servingGrams: grams, per100g, micros: MICROS[key], abv: ABV[key], barcode, source: barcode ? 'off' : 'manual', updatedAt: now },
    ]),
  )
  const foodsById = new Map([...foods.values()].map((food) => [food.id, food]))

  const meals = new Map<string, Meal>(
    MEALS.map(([key, name, servings, items]) => [
      key,
      { id: SEED_PREFIX + key, name, servings, items: items.map(([food, grams]) => ({ foodId: SEED_PREFIX + food, grams })), updatedAt: now },
    ]),
  )

  const entries: Entry[] = []
  const weights: Weight[] = []
  const waists: Waist[] = []
  const water: Water[] = []
  const checkins: Checkin[] = []
  let drinksYesterday = 0
  const checkedInAlready = new Set((await db.checkins.toArray()).filter((checkin) => !checkin.sample).map((checkin) => checkin.date))
  // A real weigh-in wins over a sample one. Earlier sample rows don't count: they're about to be replaced
  const weighedAlready = new Set(
    (await db.weights.toArray()).filter((weight) => isLive(weight) && !weight.id.startsWith(SEED_PREFIX)).map((weight) => weight.date),
  )

  const measuredAlready = new Set(
    (await db.waists.toArray()).filter((waist) => isLive(waist) && !waist.id.startsWith(SEED_PREFIX)).map((waist) => waist.date),
  )

  for (let daysAgo = DAYS - 1; daysAgo >= 0; daysAgo--) {
    const date = shiftDate(today, -daysAgo)
    // Stagger timestamps so each day's entries keep their order
    const stamp = now - daysAgo * 86_400_000

    // A slow cut from 84.6 kg with the usual day-to-day water noise, and the odd missed weigh-in
    const kg = Math.round((84.6 - (DAYS - 1 - daysAgo) * 0.07 + (next() - 0.5) * 0.9) * 10) / 10
    const missed = [5, 12, 13, 20].includes(daysAgo)

    if (!missed && !weighedAlready.has(date)) weights.push({ id: `${SEED_PREFIX}weight-${date}`, date, kg, updatedAt: stamp })

    // The tape comes out weekly, and the waist shrinks while the scale barely moves
    if (daysAgo % 7 === 3 && !measuredAlready.has(date)) {
      const cm = Math.round((93.5 - (DAYS - 1 - daysAgo) * 0.06 + (next() - 0.5) * 0.6) * 2) / 2

      waists.push({ id: `${SEED_PREFIX}waist-${date}`, date, cm, updatedAt: stamp })
    }

    // One day with nothing logged, and today only has breakfast so far
    const plates = daysAgo === 9 ? [] : [...pick(BREAKFASTS), ...(daysAgo ? [...pick(LUNCHES), ...pick(DINNERS), ...pick(SNACKS)] : [])]

    // A few craft beers roughly one night in four, the odd zero beer otherwise
    const night = next()

    if (daysAgo && plates.length && night < 0.25) plates.push(['dinner', 'ale', 1 + Math.floor(next() * 3)])
    else if (daysAgo && plates.length && night < 0.4) plates.push(['dinner', 'zero', 2])

    const drinksToday = plates.reduce((total, [, key, servings]) => total + standardDrinks(alcoholGrams({ abv: ABV[key] }, 375 * servings) ?? 0), 0)

    plates.forEach(([slot, key, servings], index) => {
      const base = { id: `${SEED_PREFIX}entry-${date}-${index}`, date, slot, servings, loggedAt: stamp + index, updatedAt: stamp + index }
      const food = foods.get(key)
      const meal = meals.get(key)

      if (food) {
        const grams = servingGrams(food) * servings

        entries.push({ ...base, foodId: food.id, name: food.name, grams, macros: scale(food.per100g, grams), micros: scaleMicros(food.micros, grams / 100), alcoholG: alcoholGrams(food, grams) })
      } else if (meal) {
        const factor = servings / meal.servings
        const eaten = portions(meal, foodsById).map(({ food: item, grams }) => ({ item, grams: grams * factor }))
        const items = eaten.map(({ item, grams }) => ({ foodId: item.id, name: item.name, grams, macros: scale(item.per100g, grams) }))
        const micros = sumMicros(eaten.map(({ item, grams }) => scaleMicros(item.micros, grams / 100)))

        entries.push({ ...base, mealId: meal.id, name: meal.name, items, macros: sum(items.map((item) => item.macros)), micros })
      }
    })

    const glasses = plates.length ? 4 + Math.floor(next() * 7) : 0

    // Sleep lifts energy and last night's drinks drag it down, on purpose and with some noise, so the
    // patterns card has something to find
    const sleepMinutes = 330 + Math.floor(next() * 13) * 15
    const bedtime = 22 * 60 + Math.floor(next() * 7) * 15
    const clock = (minutes: number) => `${String(Math.floor((minutes % 1440) / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    const level = (score: number): Level => (score > 0.66 ? 3 : score > 0.33 ? 2 : 1)
    const rested = (sleepMinutes - 330) / 180
    const sunlightMin = Math.floor(next() * 5) * 15

    // A real check-in is never overwritten, and one day is left blank
    if (daysAgo !== 16 && !checkedInAlready.has(date)) {
      checkins.push({
        id: `checkin-${date}`,
        date,
        energy: level(rested * 0.8 + next() * 0.3 - drinksYesterday * 0.12),
        mood: level(rested * 0.4 + (sunlightMin / 60) * 0.3 + next() * 0.4 - drinksYesterday * 0.06),
        soreness: level(next()),
        sleepFrom: clock(bedtime),
        sleepTo: clock(bedtime + sleepMinutes),
        sunlightMin: sunlightMin || undefined,
        sample: true,
        updatedAt: stamp,
      })
    }

    drinksYesterday = drinksToday

    for (let glass = 0; glass < glasses; glass++) {
      water.push({ id: `${SEED_PREFIX}water-${date}-${glass}`, date, ml: 250, updatedAt: stamp + glass })
    }
  }

  const { workouts, sets } = await sampleTraining(today, now, next)

  // bulkPut, so seeding twice refreshes the sample instead of doubling it
  await db.transaction('rw', [db.foods, db.meals, db.entries, db.weights, db.waists, db.water, db.checkins, db.workouts, db.sets], async () => {
    await clearSampleData()
    await db.workouts.bulkPut(workouts)
    await db.sets.bulkPut(sets)
    await db.foods.bulkPut([...foods.values()])
    await db.meals.bulkPut([...meals.values()])
    await db.entries.bulkPut(entries)
    await db.weights.bulkPut(weights)
    await db.waists.bulkPut(waists)
    await db.water.bulkPut(water)
    await db.checkins.bulkPut(checkins)
  })

  return { days: DAYS, entries: entries.length, weights: weights.length }
}

// The default programme on its training days, the weights creeping up. Counting back from today, the
// sixth planned day is missed and made up on the next free day, the third is just missed, and today is
// left to do
async function sampleTraining(today: string, now: number, next: () => number) {
  await ensureProgramme()

  const routines = (await db.routines.filter(isLive).toArray()).sort(byOrder)
  const bodyweight = new Set((await db.exercises.toArray()).filter((exercise) => exercise.bodyweight).map((exercise) => exercise.id))
  const trainedAlready = new Set((await db.workouts.toArray()).filter((workout) => isLive(workout) && !workout.sample).map((workout) => workout.date))
  const workouts: Workout[] = []
  const sets: WorkoutSet[] = []
  const trainingDays = Array.from({ length: DAYS - 1 }, (_, index) => shiftDate(today, -(index + 1))).filter((date) =>
    DEFAULT_TRAIN_DAYS.includes(fromDateKey(date).getDay()),
  )
  const [missedForGood, missedThenMadeUp] = [trainingDays[2], trainingDays[5]]
  let owed = false

  for (let daysAgo = DAYS - 1; daysAgo > 0 && routines.length; daysAgo--) {
    const date = shiftDate(today, -daysAgo)
    const stamp = now - daysAgo * 86_400_000
    const trainingDay = trainingDays.includes(date)
    const missed = date === missedForGood || date === missedThenMadeUp

    if (date === missedThenMadeUp) owed = true
    if (trainedAlready.has(date) || missed || (!trainingDay && !owed)) continue
    if (!trainingDay) owed = false

    const routine = routines[workouts.length % routines.length]
    const id = workoutId(date)
    // How many times this session has come round, which is what moves the weights
    const round = Math.floor(workouts.length / routines.length)

    workouts.push({ id, date, routineId: routine.id, name: routine.name, startedAt: stamp, finishedAt: stamp + 52 * 60_000, sample: true, updatedAt: stamp })

    routine.items.forEach((item, position) => {
      for (let set = 1; set <= item.sets; set++) {
        sets.push({
          id: `set-${date}-${item.exerciseId}-${set}`,
          workoutId: id,
          exerciseId: item.exerciseId,
          date,
          set,
          kg: bodyweight.has(item.exerciseId) ? undefined : 20 + (6 - position) * 10 + round * 2.5,
          // Later sets tire
          reps: Math.max(item.repMin, item.repMax - (set - 1) - Math.floor(next() * 2)),
          sample: true,
          updatedAt: stamp + position * 100 + set,
        })
      }
    })
  }

  return { workouts, sets }
}

export async function clearSampleData() {
  await db.workouts.filter((workout) => !!workout.sample).delete()
  await db.sets.filter((set) => !!set.sample).delete()

  await Promise.all(
    [db.foods, db.meals, db.entries, db.weights, db.waists, db.water].map((table) => table.where('id').startsWith(SEED_PREFIX).delete()),
  )
  await db.checkins.filter((checkin) => !!checkin.sample).delete()
}
