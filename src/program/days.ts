import type { LogEntry } from '../log/log'
import { addDays, type ProgramDay } from './program'

export interface DayRow {
  date: string
  plan?: ProgramDay
  entries: LogEntry[]
}

/** Every day from the first one planned or logged to the last, with none left out. */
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
  const dates = [...rows.keys()].sort()
  for (let date = dates[0]!; date < dates.at(-1)!; date = addDays(date, 1)) rowFor(date)
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date))
}
