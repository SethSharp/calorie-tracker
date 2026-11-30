import { computed } from 'vue'
import { shiftDate } from '../lib/date'
import { db, isLive } from '../lib/db'
import { weightTrend } from '../lib/trend'
import { useLiveQuery } from './useLiveQuery'

const AVERAGE_DAYS = 7

export function useWeights() {
  const weights = useLiveQuery(() => db.weights.filter(isLive).toArray(), [])
  const trend = computed(() => weightTrend(weights.value))
  const latest = computed(() => trend.value.at(-1))

  // The weight targets are worked out from: the average of that week's weigh-ins. It settles within a week
  // of a real change, where the chart's long-memory trend would take a month. A week with no weigh-ins
  // uses the last one before it, and days before the first weigh-in borrow it
  function weightOn(date: string): number | undefined {
    const from = shiftDate(date, -(AVERAGE_DAYS - 1))
    const week = trend.value.filter((point) => point.date >= from && point.date <= date)

    if (!week.length) return (trend.value.findLast((point) => point.date <= date) ?? trend.value[0])?.kg

    return Math.round((week.reduce((total, point) => total + point.kg, 0) / week.length) * 10) / 10
  }

  return { weights, trend, latest, weightOn }
}
