import type { Macros } from './db'

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

export const MACROS = [
  { key: 'protein', label: 'Protein', colour: 'bg-protein' },
  { key: 'carbs', label: 'Carbs', colour: 'bg-carbs' },
  { key: 'fat', label: 'Fat', colour: 'bg-fat' },
] as const

export function scale(per100g: Macros, grams: number): Macros {
  const factor = grams / 100

  return {
    kcal: per100g.kcal * factor,
    protein: per100g.protein * factor,
    carbs: per100g.carbs * factor,
    fat: per100g.fat * factor,
  }
}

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

export const round = (n: number) => Math.round(n)

// AU labels are kJ-first
export const kjToKcal = (kj: number) => kj / 4.184
