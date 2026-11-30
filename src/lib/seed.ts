// Sample data for looking at the charts during development. Loaded only by the dev build.
// Every row's id starts with SEED_PREFIX, so it can be removed again without touching real data
import { shiftDate, toDateKey } from './date'
import { db, isLive, type Entry, type Food, type Macros, type Meal, type Slot, type Water, type Weight } from './db'
import { servingGrams } from './log'
import { portions } from './meals'
import { scale, sum } from './nutrition'

const SEED_PREFIX = 'seed-'
const DAYS = 25

type FoodSeed = [key: string, name: string, servingGrams: number, per100g: Macros, barcode?: string]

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
]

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
      { id: SEED_PREFIX + key, name, servingGrams: grams, per100g, barcode, source: barcode ? 'off' : 'manual', updatedAt: now },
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
  const water: Water[] = []
  // A real weigh-in wins over a sample one. Earlier sample rows don't count: they're about to be replaced
  const weighedAlready = new Set(
    (await db.weights.toArray()).filter((weight) => isLive(weight) && !weight.id.startsWith(SEED_PREFIX)).map((weight) => weight.date),
  )

  for (let daysAgo = DAYS - 1; daysAgo >= 0; daysAgo--) {
    const date = shiftDate(today, -daysAgo)
    // Stagger timestamps so each day's entries keep their order
    const stamp = now - daysAgo * 86_400_000

    // A slow cut from 84.6 kg with the usual day-to-day water noise, and the odd missed weigh-in
    const kg = Math.round((84.6 - (DAYS - 1 - daysAgo) * 0.07 + (next() - 0.5) * 0.9) * 10) / 10
    const missed = [5, 12, 13, 20].includes(daysAgo)

    if (!missed && !weighedAlready.has(date)) weights.push({ id: `${SEED_PREFIX}weight-${date}`, date, kg, updatedAt: stamp })

    // One day with nothing logged, and today only has breakfast so far
    const plates = daysAgo === 9 ? [] : [...pick(BREAKFASTS), ...(daysAgo ? [...pick(LUNCHES), ...pick(DINNERS), ...pick(SNACKS)] : [])]

    plates.forEach(([slot, key, servings], index) => {
      const base = { id: `${SEED_PREFIX}entry-${date}-${index}`, date, slot, servings, loggedAt: stamp + index, updatedAt: stamp + index }
      const food = foods.get(key)
      const meal = meals.get(key)

      if (food) {
        const grams = servingGrams(food) * servings

        entries.push({ ...base, foodId: food.id, name: food.name, grams, macros: scale(food.per100g, grams) })
      } else if (meal) {
        const factor = servings / meal.servings
        const items = portions(meal, foodsById).map(({ food: item, grams }) => ({
          foodId: item.id,
          name: item.name,
          grams: grams * factor,
          macros: scale(item.per100g, grams * factor),
        }))

        entries.push({ ...base, mealId: meal.id, name: meal.name, items, macros: sum(items.map((item) => item.macros)) })
      }
    })

    const glasses = plates.length ? 4 + Math.floor(next() * 7) : 0

    for (let glass = 0; glass < glasses; glass++) {
      water.push({ id: `${SEED_PREFIX}water-${date}-${glass}`, date, ml: 250, updatedAt: stamp + glass })
    }
  }

  // bulkPut, so seeding twice refreshes the sample instead of doubling it
  await db.transaction('rw', [db.foods, db.meals, db.entries, db.weights, db.water], async () => {
    await clearSampleData()
    await db.foods.bulkPut([...foods.values()])
    await db.meals.bulkPut([...meals.values()])
    await db.entries.bulkPut(entries)
    await db.weights.bulkPut(weights)
    await db.water.bulkPut(water)
  })

  return { days: DAYS, entries: entries.length, weights: weights.length }
}

export function clearSampleData() {
  return Promise.all(
    [db.foods, db.meals, db.entries, db.weights, db.water].map((table) => table.where('id').startsWith(SEED_PREFIX).delete()),
  )
}
