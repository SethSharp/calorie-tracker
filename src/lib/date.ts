// Dates are local YYYY-MM-DD keys, never UTC timestamps: an 11pm snack belongs to today

const pad = (n: number) => String(n).padStart(2, '0')

export function toDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)

  return new Date(year, month - 1, day)
}

export function shiftDate(key: string, days: number): string {
  const date = fromDateKey(key)
  date.setDate(date.getDate() + days)

  return toDateKey(date)
}

export function formatDay(key: string): string {
  const today = toDateKey()

  if (key === today) return 'Today'
  if (key === shiftDate(today, -1)) return 'Yesterday'

  return fromDateKey(key).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
}
