import { toDateKey } from './date'
import { db, DEFAULT_SETTINGS, SETTINGS_ID, type Settings, type TargetChange } from './db'

// Sorts before every real date, so it covers all the days before the first recorded change
const BEGINNING = '0000-00-00'

const changeFrom = (settings: Settings, date: string): TargetChange => ({
  id: `targets-${date}`,
  date,
  targets: { ...settings.targets },
  autoCalories: settings.autoCalories,
  split: settings.split,
  highProtein: settings.highProtein,
  profile: settings.profile && { ...settings.profile },
  updatedAt: Date.now(),
})

// Saves the settings and records the targets as applying from today. One row per day, so
// fiddling with the numbers several times in a day leaves a single change
export function saveSettings(next: Omit<Settings, 'id' | 'updatedAt'>) {
  return db.transaction('rw', [db.settings, db.targetHistory], async () => {
    // First change ever: pin what applied until now, so the days already logged keep it
    if (!(await db.targetHistory.count())) {
      await db.targetHistory.put(changeFrom((await db.settings.get(SETTINGS_ID)) ?? DEFAULT_SETTINGS, BEGINNING))
    }

    const settings: Settings = { ...next, id: SETTINGS_ID, updatedAt: Date.now() }

    await db.settings.put(settings)
    await db.targetHistory.put(changeFrom(settings, toDateKey()))
  })
}
