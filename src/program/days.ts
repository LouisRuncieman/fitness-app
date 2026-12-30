import type { LogEntry } from '../log/log'
import type { ProgramDay } from './program'

export interface DayRow {
  date: string
  plan?: ProgramDay
  entries: LogEntry[]
}

/** Every program day, plus today and any other day with something logged, in date order. */
export function listDays(program: ProgramDay[], entries: LogEntry[], today: string): DayRow[] {
  const rows = new Map<string, DayRow>()
  const rowFor = (date: string) => {
    const row = rows.get(date) ?? { date, entries: [] }
    rows.set(date, row)
    return row
  }
  rowFor(today)
  for (const plan of program) rowFor(plan.date).plan = plan
  for (const entry of entries) rowFor(entry.date).entries.push(entry)
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date))
}
