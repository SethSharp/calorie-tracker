import { alcoholGrams } from './alcohol'
import { db, newId, tombstone, type Entry, type Food, type Macros, type Meal, type Slot } from './db'
import { portions } from './meals'
import { scaleMicros, sumMicros } from './micros'
import { scale, scaleBy, sum } from './nutrition'

export const SLOTS: { key: Slot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snacks' },
]

export function slotForNow(): Slot {
  const hour = new Date().getHours()

  if (hour < 11) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour >= 17 && hour < 21) return 'dinner'

  return 'snack'
}

// Everything logs as servings. A food with no serving size on its label counts 100g as one
export const servingGrams = (food: Food) => food.servingGrams || 100

export const servingMacros = (food: Food) => scale(food.per100g, servingGrams(food))

export function logFood(food: Food, date: string, slot: Slot, servings = 1) {
  const grams = servingGrams(food) * servings
  const now = Date.now()

  return db.entries.add({
    id: newId(),
    date,
    slot,
    foodId: food.id,
    name: food.name,
    servings,
    grams,
    macros: scale(food.per100g, grams),
    micros: scaleMicros(food.micros, grams / 100),
    alcoholG: alcoholGrams(food, grams),
    loggedAt: now,
    updatedAt: now,
  })
}

export function logMeal(meal: Meal, foods: Map<string, Food>, date: string, slot: Slot, servings = 1) {
  const factor = servings / (meal.servings || 1)
  const now = Date.now()

  const eaten = portions(meal, foods).map(({ food, grams }) => ({ food, grams: grams * factor }))

  const items = eaten.map(({ food, grams }) => ({
    foodId: food.id,
    name: food.name,
    grams,
    macros: scale(food.per100g, grams),
  }))

  return db.entries.add({
    id: newId(),
    date,
    slot,
    mealId: meal.id,
    name: meal.name,
    servings,
    items,
    macros: sum(items.map((item) => item.macros)),
    micros: sumMicros(eaten.map(({ food, grams }) => scaleMicros(food.micros, grams / 100))),
    alcoholG: eaten.reduce((total, { food, grams }) => total + (alcoholGrams(food, grams) ?? 0), 0) || undefined,
    loggedAt: now,
    updatedAt: now,
  })
}

// Rescales from the entry's own snapshot, so the saved food or meal is never touched. Zero removes it
export function setServings(entry: Entry, servings: number) {
  if (!(servings > 0)) return db.entries.update(entry.id, tombstone())

  const factor = servings / (entry.servings || 1)

  return db.entries.update(entry.id, {
    servings,
    macros: scaleBy(entry.macros, factor),
    ...(entry.micros ? { micros: scaleMicros(entry.micros, factor) } : {}),
    ...(entry.alcoholG ? { alcoholG: entry.alcoholG * factor } : {}),
    ...(entry.grams ? { grams: entry.grams * factor } : {}),
    ...(entry.items
      ? { items: entry.items.map((item) => ({ ...item, grams: item.grams * factor, macros: scaleBy(item.macros, factor) })) }
      : {}),
    updatedAt: Date.now(),
  })
}

export function setGrams(entry: Entry, grams: number) {
  if (!entry.grams) return

  return setServings(entry, ((entry.servings || 1) * grams) / entry.grams)
}

export const byLoggedAt = (a: Entry, b: Entry) => (a.loggedAt ?? a.updatedAt) - (b.loggedAt ?? b.updatedAt)

export interface Contribution {
  name: string
  macros: Macros
}

// What was actually eaten, food by food: a logged meal opens up into its items
export function contributions(entries: Entry[]): Contribution[] {
  return entries.flatMap((entry) => entry.items ?? [{ name: entry.name, macros: entry.macros }])
}
