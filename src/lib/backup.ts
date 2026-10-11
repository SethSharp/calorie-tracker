import { db, TABLES } from './db'
import { toDateKey } from './date'

type Row = { id: string; updatedAt: number }

export async function exportBackup(): Promise<void> {
  const tables = Object.fromEntries(
    await Promise.all(TABLES.map(async (name) => [name, await db.table(name).toArray()])),
  )

  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tables }, null, 2)], {
    type: 'application/json',
  })

  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `calorie-tracker-${toDateKey()}.json`
  link.click()
  // Safari cancels the download if the URL is revoked synchronously
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

// Merges rather than replaces: per row, the newer updatedAt wins
export async function importBackup(file: File): Promise<number> {
  const { tables } = JSON.parse(await file.text()) as { tables: Record<string, Row[]> }
  let written = 0

  await db.transaction('rw', TABLES.map((name) => db.table(name)), async () => {
    for (const name of TABLES) {
      const table = db.table<Row, string>(name)

      for (const row of tables[name] ?? []) {
        const existing = await table.get(row.id)

        if (!existing || row.updatedAt > existing.updatedAt) {
          await table.put(row)
          written++
        }
      }
    }
  })

  return written
}
