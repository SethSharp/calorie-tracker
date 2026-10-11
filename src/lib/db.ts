import Dexie, { type EntityTable } from 'dexie'
import type { Profile } from './targets'

export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

// Every row carries these so Phase 4 sync can push "changed since" and propagate deletes
interface Syncable {
  id: string
  updatedAt: number
  deletedAt?: number
}

export interface Food extends Syncable {
  name: string
  brand?: string
  barcode?: string
  per100g: Macros
  servingGrams?: number
  source: 'off' | 'manual'
}

export interface Meal extends Syncable {
  name: string
  items: { foodId: string; grams: number }[]
}

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface Entry extends Syncable {
  date: string
  slot: Slot
  foodId?: string
  name: string
  grams?: number
  // Snapshot at log time, so editing a food never rewrites history
  macros: Macros
}

export interface Weight extends Syncable {
  date: string
  kg: number
}

export interface Water extends Syncable {
  date: string
  ml: number
}

export interface Settings extends Syncable {
  targets: Macros
  waterMl: number
  profile?: Profile
}

export const SETTINGS_ID = 'settings'

export const DEFAULT_SETTINGS: Settings = {
  id: SETTINGS_ID,
  updatedAt: 0,
  targets: { kcal: 2000, protein: 150, carbs: 200, fat: 70 },
  waterMl: 2500,
}

export const db = new Dexie('calorie-tracker') as Dexie & {
  foods: EntityTable<Food, 'id'>
  meals: EntityTable<Meal, 'id'>
  entries: EntityTable<Entry, 'id'>
  weights: EntityTable<Weight, 'id'>
  water: EntityTable<Water, 'id'>
  settings: EntityTable<Settings, 'id'>
}

db.version(1).stores({
  foods: 'id, barcode, name, updatedAt',
  meals: 'id, updatedAt',
  entries: 'id, date, foodId, updatedAt',
  weights: 'id, date, updatedAt',
  water: 'id, date, updatedAt',
  settings: 'id',
})

export const TABLES = ['foods', 'meals', 'entries', 'weights', 'water', 'settings'] as const

export const newId = () => crypto.randomUUID()

export const isLive = (row: Syncable) => !row.deletedAt

export function tombstone() {
  const now = Date.now()

  return { deletedAt: now, updatedAt: now }
}
