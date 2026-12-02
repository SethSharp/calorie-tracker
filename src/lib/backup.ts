import { toDateKey } from './date'
import { db, type PhotoData } from './db'

const APP = 'calorie-tracker'
const FORMAT = 1
const NOT_OURS = 'That file is not a backup from this app.'
const DAMAGED = 'That backup is damaged. Nothing was changed.'
// Compared by name: inside a transaction Dexie hands out a different table object than `db.photoData`
const IMAGES = 'photoData'

type Row = { id: string; updatedAt?: number; deletedAt?: number }
type StoredImage = Omit<PhotoData, 'data'> & { data: string }

interface Backup {
  app: typeof APP
  format: number
  exportedAt: number
  tables: Record<string, Row[]>
}

// In chunks: spreading a whole photo into one call overflows the stack
function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''

  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))

  return btoa(binary)
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0)).buffer

// Everything in the database as one JSON file, deleted rows included so an import can't bring them back.
// Read in one transaction, so a photo added halfway through can't be exported without its image
export async function exportBackup(): Promise<File> {
  const tables: Backup['tables'] = {}

  await db.transaction('r', db.tables, async () => {
    for (const table of db.tables) {
      const rows = await table.toArray()

      tables[table.name] = table.name === IMAGES ? rows.map((row: PhotoData) => ({ ...row, data: toBase64(row.data) })) : rows
    }
  })

  const backup: Backup = { app: APP, format: FORMAT, exportedAt: Date.now(), tables }

  return new File([JSON.stringify(backup)], `${APP}-${toDateKey()}.json`, { type: 'application/json' })
}

function parse(text: string): Backup {
  let backup: Partial<Backup> | undefined

  try {
    backup = JSON.parse(text)
  } catch {
    throw new Error(NOT_OURS)
  }

  if (backup?.app !== APP || !backup.tables || typeof backup.tables !== 'object') throw new Error(NOT_OURS)
  if (backup.format !== FORMAT) throw new Error('That backup is from a newer version of the app. Update this one first.')

  const rows = Object.values(backup.tables)

  if (!rows.every((table) => Array.isArray(table) && table.every((row) => typeof row?.id === 'string'))) throw new Error(DAMAGED)

  return backup as Backup
}

// Merges a backup into what's here, row by row: whichever copy was changed last wins, so importing twice
// or importing an old file never loses newer entries. Returns how many rows it wrote
export async function importBackup(file: Blob): Promise<number> {
  const backup = parse(await file.text())
  const images = (backup.tables[IMAGES] ?? []) as unknown as StoredImage[]

  if (!images.every((image) => typeof image.data === 'string')) throw new Error(DAMAGED)

  let written = 0

  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      const rows = backup.tables[table.name]

      if (!rows || table.name === IMAGES) continue

      const existing = new Map((await table.toArray()).map((row: Row) => [row.id, row.updatedAt ?? 0]))
      const newer = rows.filter((row) => !existing.has(row.id) || (row.updatedAt ?? 0) > existing.get(row.id)!)

      await table.bulkPut(newer)
      written += newer.length
    }

    // Images follow their photo rows as they now stand: one is only kept while its photo is live, so an
    // old backup can't bring back the image of a photo deleted since
    const live = new Set((await db.photos.filter((photo) => !photo.deletedAt).primaryKeys()) as string[])
    const here = (await db.photoData.toCollection().primaryKeys()) as string[]
    const missing = images.filter((image) => live.has(image.id) && !here.includes(image.id))

    await db.photoData.bulkDelete(here.filter((id) => !live.has(id)))
    await db.photoData.bulkPut(missing.map((image) => ({ ...image, data: fromBase64(image.data) })))
    written += missing.length
  })

  return written
}

// The share sheet on a phone, where "Save to Files" is the way out of the browser. A plain download
// elsewhere. Call it straight from a tap: iOS won't open the sheet once the tap has gone stale
export async function saveFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (error) {
      // Closing the sheet isn't a failure. Anything else falls through to the download
      if ((error as Error).name === 'AbortError') return
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
