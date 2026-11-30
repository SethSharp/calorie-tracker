import type { Micros } from './db'
import type { Profile } from './targets'

// Daily reference intakes for adults, from the Australian and New Zealand Nutrient Reference Values
export const MICROS = [
  {
    key: 'ironMg',
    label: 'Iron',
    unit: 'mg',
    // Open Food Facts stores every nutrient in grams per 100g
    offKey: 'iron_100g',
    perGram: 1000,
    reference: (profile?: Profile) => (profile?.sex === 'female' && age(profile) <= 50 ? 18 : 8),
  },
  { key: 'vitaminCMg', label: 'Vitamin C', unit: 'mg', offKey: 'vitamin-c_100g', perGram: 1000, reference: () => 45 },
  {
    key: 'vitaminDUg',
    label: 'Vitamin D',
    unit: 'µg',
    offKey: 'vitamin-d_100g',
    perGram: 1_000_000,
    reference: (profile?: Profile) => (profile && age(profile) > 70 ? 15 : profile && age(profile) > 50 ? 10 : 5),
  },
] as const satisfies { key: keyof Micros; [field: string]: unknown }[]

const age = (profile: Profile) => new Date().getFullYear() - profile.birthYear

export const hasMicros = (micros?: Micros) => !!micros && MICROS.some((micro) => micros[micro.key] !== undefined)

// Nutrients a food has no figure for stay absent, so "no data" never turns into "zero"
export function scaleMicros(micros: Micros | undefined, factor: number): Micros | undefined {
  if (!hasMicros(micros)) return undefined

  return Object.fromEntries(
    MICROS.flatMap((micro) => (micros![micro.key] === undefined ? [] : [[micro.key, micros![micro.key]! * factor]])),
  )
}

export function sumMicros(list: (Micros | undefined)[]): Micros | undefined {
  const total: Micros = {}

  for (const micros of list) {
    for (const micro of MICROS) {
      if (micros?.[micro.key] !== undefined) total[micro.key] = (total[micro.key] ?? 0) + micros[micro.key]!
    }
  }

  return hasMicros(total) ? total : undefined
}

// Blank form fields arrive as empty strings or NaN; only real numbers are kept
export function cleanMicros(micros: Micros): Micros | undefined {
  return scaleMicros(
    Object.fromEntries(MICROS.flatMap((micro) => (Number.isFinite(micros[micro.key]) ? [[micro.key, micros[micro.key]]] : []))),
    1,
  )
}
