import { db, newId, type Food, type Meal, type Slot } from './db'
import { scale, sum } from './nutrition'

export interface Portion {
  food: Food
  grams: number
}

// Resolve a meal's items against the food library. Items whose food was deleted drop out
export function portions(meal: Meal, foods: Map<string, Food>): Portion[] {
  return meal.items.flatMap((item) => {
    const food = foods.get(item.foodId)

    return food ? [{ food, grams: item.grams }] : []
  })
}

export const portionMacros = (list: Portion[]) => sum(list.map(({ food, grams }) => scale(food.per100g, grams)))

// One entry per item, so each keeps its own grams and can be edited or removed on the day.
// Staggered updatedAt keeps the meal's order in Today, which sorts by it
export function logPortions(list: Portion[], date: string, slot: Slot) {
  const now = Date.now()

  return db.entries.bulkAdd(
    list.map(({ food, grams }, index) => ({
      id: newId(),
      date,
      slot,
      foodId: food.id,
      name: food.name,
      grams,
      macros: scale(food.per100g, grams),
      updatedAt: now + index,
    })),
  )
}
