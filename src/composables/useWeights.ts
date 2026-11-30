import { computed } from 'vue'
import { db, isLive } from '../lib/db'
import { weightTrend } from '../lib/trend'
import { useLiveQuery } from './useLiveQuery'

export function useWeights() {
  const weights = useLiveQuery(() => db.weights.filter(isLive).toArray(), [])
  const trend = computed(() => weightTrend(weights.value))
  const latest = computed(() => trend.value.at(-1))

  return { weights, trend, latest }
}
