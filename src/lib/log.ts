import { alcoholGrams } from './alcohol'
import { db, isLive, newId, tombstone, type Entry, type Food, type Macros, type Meal, type Slot } from './db'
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

// Logging something already in that slot adds a serving to it, so a double tap or a second scan can't
// leave two rows where the Add screen only knows how to show one
function addOrIncrement(match: (entry: Entry) => boolean, date: string, servings: number, create: (now: number) => Entry) {
  return db.transaction('rw', db.entries, async () => {
    const existing = await db.entries.where('date').equals(date).filter((entry) => isLive(entry) && match(entry)).first()

    if (existing) return setServings(existing, (existing.servings || 1) + servings)

    await db.entries.add(create(Date.now()))
  })
}

export function logFood(food: Food, date: string, slot: Slot, servings = 1) {
  const grams = servingGrams(food) * servings

  return addOrIncrement(
    (entry) => entry.slot === slot && entry.foodId === food.id,
    date,
    servings,
    (now) => ({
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
    }),
  )
}

export function logMeal(meal: Meal, foods: Map<string, Food>, date: string, slot: Slot, servings = 1) {
  const factor = servings / (meal.servings || 1)
  const eaten = portions(meal, foods).map(({ food, grams }) => ({ food, grams: grams * factor }))

  const items = eaten.map(({ food, grams }) => ({
    foodId: food.id,
    name: food.name,
    grams,
    macros: scale(food.per100g, grams),
  }))

  return addOrIncrement(
    (entry) => entry.slot === slot && entry.mealId === meal.id,
    date,
    servings,
    (now) => ({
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
    }),
  )
}

// Rescales from the entry's own snapshot, so the saved food or meal is never touched. Zero removes it.
// `entry` is what the screen was showing, which can be a tap behind the database. The change asked for is
// the step from that to `servings`, applied to the stored row, so two quick taps both land
export function setServings(entry: Entry, servings: number) {
  if (!(servings > 0)) return db.entries.update(entry.id, tombstone())

  return db.transaction('rw', db.entries, async () => {
    const current = await db.entries.get(entry.id)

    if (!current || !isLive(current)) return

    const before = current.servings || 1
    const after = before + (servings - (entry.servings || 1))

    if (!(after > 0)) return db.entries.update(entry.id, tombstone())

    const factor = after / before

    await db.entries.update(entry.id, {
      servings: after,
      macros: scaleBy(current.macros, factor),
      ...(current.micros ? { micros: scaleMicros(current.micros, factor) } : {}),
      ...(current.alcoholG ? { alcoholG: current.alcoholG * factor } : {}),
      ...(current.grams ? { grams: current.grams * factor } : {}),
      ...(current.items
        ? { items: current.items.map((item) => ({ ...item, grams: item.grams * factor, macros: scaleBy(item.macros, factor) })) }
        : {}),
      // Entries from before `loggedAt` existed were ordered by `updatedAt`. Pin it so the edit doesn't move them
      ...(current.loggedAt ? {} : { loggedAt: current.updatedAt }),
      updatedAt: Date.now(),
    })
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
