import type { Checkin, Level } from './db'

export const MOODS: { level: Level; label: string }[] = [
  { level: 1, label: 'Sad' },
  { level: 2, label: 'Okay' },
  { level: 3, label: 'Happy' },
]

export const ENERGIES: { level: Level; label: string }[] = [
  { level: 1, label: 'Low' },
  { level: 2, label: 'Medium' },
  { level: 3, label: 'High' },
]

export const SORENESS: { level: Level; label: string }[] = [
  { level: 1, label: 'Fresh' },
  { level: 2, label: 'A bit sore' },
  { level: 3, label: 'Very sore' },
]

// `rising` starts the sentence "Higher energy on days with more sleep"
export const OUTCOMES = [
  { key: 'energy', label: 'Energy', levels: ENERGIES, rising: 'Higher energy' },
  { key: 'mood', label: 'Mood', levels: MOODS, rising: 'A better mood' },
  { key: 'soreness', label: 'Soreness', levels: SORENESS, rising: 'More soreness' },
] as const

export type Outcome = (typeof OUTCOMES)[number]['key']

const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number)

  return hours * 60 + mins
}

// Bedtime to wake time, wrapping past midnight: 22:30 to 06:15 is 7.75 hours
export function sleepHours({ sleepFrom, sleepTo }: Pick<Checkin, 'sleepFrom' | 'sleepTo'>): number | undefined {
  if (!sleepFrom || !sleepTo || sleepFrom === sleepTo) return undefined

  return ((minutes(sleepTo) - minutes(sleepFrom) + 1440) % 1440) / 60
}

export function formatHours(hours: number) {
  const whole = Math.floor(hours + 1 / 120)
  const mins = Math.round((hours - whole) * 60)

  return mins > 0 ? `${whole} h ${mins} min` : `${whole} h`
}

// One day's numbers, lined up for comparison. Anything not logged that day is absent
export interface DayFacts {
  date: string
  mood?: Level
  energy?: Level
  soreness?: Level
  sleep?: number
  sunlight?: number
  water?: number
  // Standard drinks. Zero on a day with food logged and no drinks, absent when nothing was logged
  alcohol?: number
  alcoholBefore?: number
  kcal?: number
  kcalBefore?: number
  protein?: number
  carbs?: number
  weight?: number
}

export const FACTORS = [
  { key: 'sleep', label: 'Sleep', unit: 'h', digits: 1, more: 'more sleep', less: 'less sleep' },
  { key: 'water', label: 'Water', unit: 'ml', digits: 0, more: 'more water', less: 'less water' },
  { key: 'alcohol', label: 'Alcohol', unit: 'drinks', digits: 1, more: 'more alcohol', less: 'less alcohol' },
  {
    key: 'alcoholBefore',
    label: 'Alcohol the day before',
    unit: 'drinks',
    digits: 1,
    more: 'more alcohol the day before',
    less: 'less alcohol the day before',
  },
  { key: 'kcal', label: 'Calories', unit: 'kcal', digits: 0, more: 'more calories', less: 'fewer calories' },
  {
    key: 'kcalBefore',
    label: 'Calories the day before',
    unit: 'kcal',
    digits: 0,
    more: 'more calories the day before',
    less: 'fewer calories the day before',
  },
  { key: 'protein', label: 'Protein', unit: 'g', digits: 0, more: 'more protein', less: 'less protein' },
  { key: 'carbs', label: 'Carbs', unit: 'g', digits: 0, more: 'more carbs', less: 'fewer carbs' },
  { key: 'sunlight', label: 'Sunlight', unit: 'min', digits: 0, more: 'more sunlight', less: 'less sunlight' },
  { key: 'weight', label: 'Weight', unit: 'kg', digits: 1, more: 'a higher weight', less: 'a lower weight' },
] as const satisfies { key: keyof DayFacts; [field: string]: unknown }[]

// Below this many days a pattern is as likely to be chance as anything real
export const MIN_DAYS = 14

const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length

// Pearson correlation, -1 to 1. Undefined when either side never varies
export function correlation(pairs: [number, number][]): number | undefined {
  if (pairs.length < 2) return undefined

  const meanX = mean(pairs.map(([x]) => x))
  const meanY = mean(pairs.map(([, y]) => y))
  let covariance = 0
  let spreadX = 0
  let spreadY = 0

  for (const [x, y] of pairs) {
    covariance += (x - meanX) * (y - meanY)
    spreadX += (x - meanX) ** 2
    spreadY += (y - meanY) ** 2
  }

  return spreadX && spreadY ? covariance / Math.sqrt(spreadX * spreadY) : undefined
}

// A link only counts once it's bigger than chance would throw up in that many days. Ten factors are
// checked at once, so the bar is the 99% line (2.6 / sqrt(days)) rather than the usual 95%: at 95% one
// of the ten would light up by luck nearly half the time. A fortnight of data takes a very strong pattern
export function linkStrength(r: number, days: number) {
  const size = Math.abs(r)

  if (size < 2.6 / Math.sqrt(days)) return undefined
  if (size < 0.4) return 'weak'
  if (size < 0.6) return 'moderate'

  return 'strong'
}

// How each factor moves with mood or energy: its average at each level, and how tightly the two track
export function analyse(days: DayFacts[], outcome: Outcome) {
  return FACTORS.map((factor) => {
    const pairs = days.flatMap((day): [number, number][] => {
      const level = day[outcome]
      const value = day[factor.key]

      return level !== undefined && value !== undefined ? [[value, level]] : []
    })

    const averages = ([1, 2, 3] as const).map((level) => {
      const values = pairs.filter(([, at]) => at === level).map(([value]) => value)

      return values.length ? mean(values) : undefined
    })

    const r = pairs.length >= MIN_DAYS ? correlation(pairs) : undefined

    return { ...factor, days: pairs.length, averages, r, strength: r === undefined ? undefined : linkStrength(r, pairs.length) }
  })
}
