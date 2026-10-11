import type { Weight } from './db'

export interface TrendPoint {
  date: string
  kg: number
  trend: number
}

// Exponential moving average (Hacker's Diet): daily water swings are noise, the trend is the signal
export function weightTrend(weights: Weight[], smoothing = 0.1): TrendPoint[] {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  let trend: number | undefined

  return sorted.map(({ date, kg }) => {
    trend = trend === undefined ? kg : trend + smoothing * (kg - trend)

    return { date, kg, trend }
  })
}
