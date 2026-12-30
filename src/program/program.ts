import { parseCsv } from '../csv'

export interface ProgramDay {
  /** YYYY-MM-DD */
  date: string
  session: string
  goal: string
  minimum: string
}

export type Lookup =
  | { kind: 'session'; day: ProgramDay }
  | { kind: 'before'; firstDay: ProgramDay }
  | { kind: 'after'; lastDay: ProgramDay }
  /** Inside the program's dates, but with no row for this one. */
  | { kind: 'gap' }
  | { kind: 'empty' }

const COLUMNS = {
  date: 'Date',
  session: 'Session',
  goal: 'Goal session',
  minimum: '15-minute minimum',
} as const

export function parseProgram(csv: string): ProgramDay[] {
  const [header = [], ...rows] = parseCsv(csv)
  const index = (name: string) => {
    const found = header.indexOf(name)
    if (found === -1) throw new Error(`The program is missing the "${name}" column`)
    return found
  }
  const at = {
    date: index(COLUMNS.date),
    session: index(COLUMNS.session),
    goal: index(COLUMNS.goal),
    minimum: index(COLUMNS.minimum),
  }
  return rows
    .map((row) => {
      const date = row[at.date] ?? ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`The program has an invalid date: "${date}"`)
      return {
        date,
        session: row[at.session] ?? '',
        // The screen has its own labels, so drop the ones written in the file.
        goal: (row[at.goal] ?? '').replace(/^Goal:\s*/, ''),
        minimum: (row[at.minimum] ?? '').replace(/^Minimum:\s*/, ''),
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** The calendar date on the phone, not in UTC. */
export function localDate(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function lookUp(program: ProgramDay[], date: string): Lookup {
  const firstDay = program[0]
  const lastDay = program[program.length - 1]
  if (!firstDay || !lastDay) return { kind: 'empty' }
  const day = program.find((candidate) => candidate.date === date)
  if (day) return { kind: 'session', day }
  if (date < firstDay.date) return { kind: 'before', firstDay }
  if (date > lastDay.date) return { kind: 'after', lastDay }
  return { kind: 'gap' }
}

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

export function addDays(date: string, days: number): string {
  const moved = atNoon(date)
  moved.setDate(moved.getDate() + days)
  return localDate(moved)
}

export const formatDate = (date: string) =>
  atNoon(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export const formatShortDate = (date: string) =>
  atNoon(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
