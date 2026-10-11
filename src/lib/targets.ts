import type { Macros } from './db'

export type Sex = 'male' | 'female'

export interface Profile {
  sex: Sex
  birthYear: number
  heightCm: number
  activity: number
  goalKg: number
  rateKg: number
}

export const ACTIVITY_LEVELS = [
  { factor: 1.2, label: 'Sedentary', hint: 'Desk job, little exercise' },
  { factor: 1.375, label: 'Light', hint: 'Exercise 1-3 days a week' },
  { factor: 1.55, label: 'Moderate', hint: 'Exercise 3-5 days a week' },
  { factor: 1.725, label: 'Very active', hint: 'Hard exercise 6-7 days a week' },
  { factor: 1.9, label: 'Extreme', hint: 'Physical job plus training' },
]

const KCAL_PER_KG = 7700

// Mifflin-St Jeor: the most accurate of the standard formulas, still roughly ±10% for an individual
export function bmr({ sex, birthYear, heightCm }: Profile, weightKg: number): number {
  const age = new Date().getFullYear() - birthYear

  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
}

export function calculateTargets(profile: Profile, weightKg: number) {
  const maintenance = bmr(profile, weightKg) * profile.activity
  const difference = profile.goalKg - weightKg
  const direction = Math.abs(difference) < 0.5 ? 0 : Math.sign(difference)

  const dailyAdjustment = (direction * profile.rateKg * KCAL_PER_KG) / 7
  const kcal = Math.round((maintenance + dailyAdjustment) / 10) * 10

  // Protein is the evidence-based part: 1.6-2.2 g/kg, higher in a deficit to protect muscle
  const protein = Math.round(weightKg * (direction < 0 ? 2.2 : 1.8))
  // Fat is a floor (~25% of energy), carbs fill the rest
  const fat = Math.round((kcal * 0.25) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))

  const targets: Macros = { kcal, protein, carbs, fat }

  return {
    targets,
    maintenance: Math.round(maintenance / 10) * 10,
    direction,
    weeks: direction ? Math.ceil(Math.abs(difference) / profile.rateKg) : undefined,
  }
}
