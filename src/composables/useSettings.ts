import { computed } from 'vue'
import { db, DEFAULT_SETTINGS, SETTINGS_ID } from '../lib/db'
import { useLiveQuery } from './useLiveQuery'

export function useSettings() {
  const stored = useLiveQuery(() => db.settings.get(SETTINGS_ID), undefined)

  return computed(() => stored.value ?? DEFAULT_SETTINGS)
}
