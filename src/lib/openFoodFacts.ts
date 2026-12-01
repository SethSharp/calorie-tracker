import type { Macros, Micros } from './db'
import { cleanMicros, MICROS } from './micros'
import { kjToKcal } from './nutrition'

export interface OffProduct {
  name: string
  brand?: string
  servingGrams?: number
  per100g: Macros
  micros?: Micros
  abv?: number
}

interface OffResponse {
  status: number
  product?: {
    product_name?: string
    product_name_en?: string
    brands?: string
    serving_quantity?: number | string
    nutriments?: Record<string, number | undefined>
  }
}

const FIELDS = 'product_name,product_name_en,brands,serving_quantity,nutriments'

// CORS-enabled, no key. Browsers can't set User-Agent, so OFF sees this as a normal web client
export async function lookupBarcode(barcode: string): Promise<OffProduct | undefined> {
  const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}`)

  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`Open Food Facts returned ${response.status}`)

  const { status, product } = (await response.json()) as OffResponse

  if (status !== 1 || !product) return undefined

  const n = product.nutriments ?? {}
  // AU products often only carry kJ. `energy_100g` is always kJ
  const kj = n['energy-kj_100g'] ?? n['energy_100g']
  const kcal = n['energy-kcal_100g'] ?? (kj ? kjToKcal(kj) : 0)

  return {
    name: product.product_name_en || product.product_name || '',
    brand: product.brands?.split(',')[0]?.trim() || undefined,
    servingGrams: Number(product.serving_quantity) || undefined,
    // Listed as percent by volume, despite the `_100g` name
    abv: Number(n['alcohol_100g']) > 0 && Number(n['alcohol_100g']) <= 100 ? Number(n['alcohol_100g']) : undefined,
    // Only there when someone has entered them, which is mostly fortified products
    micros: cleanMicros(
      // A blank or null field is "not listed", which must not turn into a zero
      Object.fromEntries(MICROS.map((micro) => [micro.key, typeof n[micro.offKey] === 'number' ? n[micro.offKey]! * micro.perGram : undefined])),
    ),
    per100g: {
      kcal: Math.round(kcal),
      protein: n['proteins_100g'] ?? 0,
      carbs: n['carbohydrates_100g'] ?? 0,
      fat: n['fat_100g'] ?? 0,
    },
  }
}
