import { db, isLive, type Macros } from '../lib/db'
import { calculateCalories, splitMacros } from '../lib/targets'
import { useLiveQuery } from './useLiveQuery'
import { useSettings } from './useSettings'
import { useWeights } from './useWeights'

// Targets are per day: each day uses the settings in force then and the weight as it was then.
// A week at 74 kg is judged against 74 kg targets, even after the scale and the settings have moved on
export function useTargets() {
  const settings = useSettings()
  const { weightOn } = useWeights()
  const history = useLiveQuery(() => db.targetHistory.orderBy('date').filter(isLive).toArray(), [])

  function targetsOn(date: string): Macros {
    const change = history.value.findLast((candidate) => candidate.date <= date) ?? settings.value
    // With no weigh-ins at all, the weight typed into the details form stands in
    const weightKg = weightOn(date) ?? change.profile?.weightKg
    const kcal = change.autoCalories && change.profile && weightKg ? calculateCalories(change.profile, weightKg).kcal : change.targets.kcal

    return change.split === 'manual' ? { ...change.targets, kcal } : splitMacros(kcal, weightKg, change.highProtein)
  }

  return { targetsOn }
}
