import type { Macros } from './db'

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

export const MACROS = [
  { key: 'protein', label: 'Protein', colour: 'bg-protein', text: 'text-protein', unit: 'g', kcalPerGram: 4 },
  { key: 'carbs', label: 'Carbs', colour: 'bg-carbs', text: 'text-carbs', unit: 'g', kcalPerGram: 4 },
  { key: 'fat', label: 'Fat', colour: 'bg-fat', text: 'text-fat', unit: 'g', kcalPerGram: 9 },
] as const

export const ENERGY = { key: 'kcal', label: 'Calories', colour: 'bg-accent', text: 'text-accent', unit: 'kcal' } as const

export function scaleBy(macros: Macros, factor: number): Macros {
  return {
    kcal: macros.kcal * factor,
    protein: macros.protein * factor,
    carbs: macros.carbs * factor,
    fat: macros.fat * factor,
  }
}

export const scale = (per100g: Macros, grams: number) => scaleBy(per100g, grams / 100)

export function sum(list: Macros[]): Macros {
  return list.reduce(
    (total, m) => ({
      kcal: total.kcal + m.kcal,
      protein: total.protein + m.protein,
      carbs: total.carbs + m.carbs,
      fat: total.fat + m.fat,
    }),
    ZERO,
  )
}

// A cleared number field hands back an empty string. Anything that isn't a real number is zero
export const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

export const numbers = (macros: Macros): Macros => ({
  kcal: number(macros.kcal),
  protein: number(macros.protein),
  carbs: number(macros.carbs),
  fat: number(macros.fat),
})

export const round = (n: number) => Math.round(n)

// One decimal at most, and no trailing ".0": 1, 1.5, 0.3
export const formatAmount = (n: number) => String(Math.round(n * 10) / 10)

// AU labels are kJ-first
export const kjToKcal = (kj: number) => kj / 4.184
