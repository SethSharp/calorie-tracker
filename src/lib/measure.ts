import { fromDateKey, shiftDate } from './date'
import { db, DEFAULT_SETTINGS, SETTINGS_ID } from './db'

// The latest `weekday` on or before `date`. A measurement from then on covers that week
export function dueFrom(date: string, weekday: number): string {
  return shiftDate(date, -((fromDateKey(date).getDay() - weekday + 7) % 7))
}

// The measure day is no part of the calorie targets, hence not `saveSettings`
export function setMeasureDay(day: number) {
  return db.transaction('rw', db.settings, async () => {
    const settings = (await db.settings.get(SETTINGS_ID)) ?? DEFAULT_SETTINGS

    await db.settings.put({ ...settings, measureDay: day, updatedAt: Date.now() })
  })
}
