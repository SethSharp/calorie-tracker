import type { Macros } from './db'

export type Sex = 'male' | 'female'

export interface Profile {
  sex: Sex
  birthYear: number
  heightCm: number
  activity: number
  // Hold the current weight: no goal weight or rate involved
  maintain?: boolean
  goalKg: number
  rateKg: number
  // The weight last used in the calculator, for when there's no weigh-in to go on
  weightKg?: number
}

export const ACTIVITY_LEVELS = [
  { factor: 1.2, label: 'Sedentary', hint: 'Desk job, little exercise' },
  { factor: 1.375, label: 'Light', hint: 'Exercise 1-3 days a week' },
  { factor: 1.55, label: 'Moderate', hint: 'Exercise 3-5 days a week' },
  { factor: 1.725, label: 'Very active', hint: 'Hard exercise 6-7 days a week' },
  { factor: 1.9, label: 'Extreme', hint: 'Physical job plus training' },
]

const KCAL_PER_KG = 7700

// Protein is set by bodyweight, the evidence-based part: 1.6 g/kg covers most training, 2.2 g/kg is the
// high end, worth it in a deficit to protect muscle
export const PROTEIN_G_PER_KG = { standard: 1.6, high: 2.2 }

// With no weigh-in yet there's no bodyweight to work from, so fall back to a share of energy
const PROTEIN_ENERGY_SHARE = { standard: 0.25, high: 0.35 }

// Fat is a floor for hormones and absorption, carbs fill whatever energy is left
const FAT_ENERGY_SHARE = 0.25

export function splitMacros(kcal: number, weightKg?: number, highProtein = false): Macros {
  const level = highProtein ? 'high' : 'standard'
  const fat = Math.round((kcal * FAT_ENERGY_SHARE) / 9)
  const wanted = weightKg ? weightKg * PROTEIN_G_PER_KG[level] : (kcal * PROTEIN_ENERGY_SHARE[level]) / 4
  // On a very low calorie target protein can't take more than what fat leaves
  const protein = Math.round(Math.max(0, Math.min(wanted, (kcal - fat * 9) / 4)))
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))

  return { kcal, protein, carbs, fat }
}

// Mifflin-St Jeor: the most accurate of the standard formulas, still roughly ±10% for an individual
export function bmr({ sex, birthYear, heightCm }: Profile, weightKg: number): number {
  const age = new Date().getFullYear() - birthYear

  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
}

export function calculateCalories(profile: Profile, weightKg: number) {
  const maintenance = bmr(profile, weightKg) * profile.activity
  const difference = profile.maintain ? 0 : profile.goalKg - weightKg
  const direction = Math.abs(difference) < 0.5 ? 0 : Math.sign(difference)

  const dailyAdjustment = (direction * profile.rateKg * KCAL_PER_KG) / 7

  return {
    kcal: Math.round((maintenance + dailyAdjustment) / 10) * 10,
    maintenance: Math.round(maintenance / 10) * 10,
    direction,
    weeks: direction ? Math.ceil(Math.abs(difference) / profile.rateKg) : undefined,
  }
}
