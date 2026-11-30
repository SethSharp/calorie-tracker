import type { Food, Meal } from './db'
import { scale, scaleBy, sum } from './nutrition'

export interface Portion {
  food: Food
  grams: number
}

// Resolve a meal's items against the food library. Items whose food was deleted drop out
export function portions(meal: Pick<Meal, 'items'>, foods: Map<string, Food>): Portion[] {
  return meal.items.flatMap((item) => {
    const food = foods.get(item.foodId)

    return food ? [{ food, grams: item.grams }] : []
  })
}

export const portionMacros = (list: Portion[]) => sum(list.map(({ food, grams }) => scale(food.per100g, grams)))

export const mealServingMacros = (meal: Meal, foods: Map<string, Food>) =>
  scaleBy(portionMacros(portions(meal, foods)), 1 / (meal.servings || 1))
