import { computed } from 'vue'
import type { Macros } from '../lib/db'
import { splitMacros } from '../lib/targets'
import { useSettings } from './useSettings'
import { useWeights } from './useWeights'

// The day's targets. In auto mode the macros follow the weight trend, so they move as the scale does
export function useTargets() {
  const settings = useSettings()
  const { latest } = useWeights()

  return computed<Macros>(() => {
    const { targets, split, highProtein } = settings.value

    return split === 'manual' ? targets : splitMacros(targets.kcal, latest.value?.trend, highProtein)
  })
}
