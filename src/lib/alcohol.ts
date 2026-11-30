import type { Entry, Food } from './db'

// Ethanol weighs 0.789 g per ml
const ETHANOL_DENSITY = 0.789

// An Australian standard drink is 10 g of pure alcohol
const GRAMS_PER_STANDARD_DRINK = 10

// A drink's amount is logged in grams like everything else, which for beer and wine is within a
// percent or two of its ml. Undefined for anything that isn't a drink, and for 0%
export function alcoholGrams(food: Pick<Food, 'abv'>, amount: number): number | undefined {
  return food.abv ? amount * (food.abv / 100) * ETHANOL_DENSITY : undefined
}

export const standardDrinks = (grams: number) => grams / GRAMS_PER_STANDARD_DRINK

export const totalAlcohol = (entries: Entry[]) => entries.reduce((total, entry) => total + (entry.alcoholG ?? 0), 0)
