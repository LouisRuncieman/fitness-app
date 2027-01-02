import { parseCsv } from '../csv'
import type { PlannedExercise } from '../log/exercise'
import { parsePlan } from '../log/plan'

/** Each kind of training has its own colour and pattern. */
export const TRAINING_TYPES = ['running', 'powerlifting', 'calisthenics', 'bodybuilding', 'yoga', 'conditioning'] as const
export type TrainingType = (typeof TRAINING_TYPES)[number]

/*
 * All gym lifting is weight training. It is still stored as "powerlifting", which is what the log and
 * programs of before hold, and "bodybuilding" from then is the same thing.
 */
export const typeName = (type: TrainingType) => (type === 'powerlifting' || type === 'bodybuilding' ? 'weight training' : type)
/** Those to choose from. */
export const CHOOSABLE_TYPES: TrainingType[] = ['running', 'powerlifting', 'calisthenics', 'yoga', 'conditioning']
const typeFrom = (text = '') => {
  const name = text.trim().toLowerCase()
  if (/^(weight ?training|weights|weightlifting|bodybuilding)$/.test(name)) return 'powerlifting' as const
  return TRAINING_TYPES.find((known) => known === name)
}

export interface ProgramDay {
  /** YYYY-MM-DD */
  date: string
  session: string
  goal: string
  minimum: string
  type: TrainingType
  /** The one thing to do in the minimum, such as "Jog". Programs made before this have none. */
  minimumExercise?: string
  /** For a small tile, such as "Heavy legs". Programs made before this have none. */
  shortName?: string
  /** The exact prescription, where there is one. */
  exercises: PlannedExercise[]
}

type Lookup =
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
  type: 'Type',
} as const

export function parseProgram(csv: string): ProgramDay[] {
  // Spreadsheets in some languages use semicolons, and a table that was copied has tabs.
  const heading = csv.split('\n', 1)[0]!
  const separator = heading.includes(',') ? ',' : heading.includes(';') ? ';' : '\t'
  const [first = [], ...rows] = parseCsv(csv, separator)
  const header = first.map((name) => name.trim().toLowerCase())
  const index = (name: string) => {
    const found = header.indexOf(name.toLowerCase())
    if (found === -1) throw new Error(`The program is missing the "${name}" column`)
    return found
  }
  const at = {
    date: index(COLUMNS.date),
    session: index(COLUMNS.session),
    goal: index(COLUMNS.goal),
    minimum: index(COLUMNS.minimum),
    type: index(COLUMNS.type),
  }
  // Optional: a loose program only has goals.
  const exercises = header.indexOf('exercises')
  const weekday = header.indexOf('day')
  const bare = header.indexOf('minimum exercise')
  const short = header.indexOf('short name')
  const seen = new Set<string>()
  return rows
    .filter((row) => row.some((cell) => cell.trim() !== ''))
    .map((row) => {
      const date = (row[at.date] ?? '').trim()
      if (!isDate(date)) throw new Error(`The program has an invalid date: "${date}". Dates look like 2027-01-31.`)
      if (seen.has(date)) throw new Error(`The program has ${date} twice`)
      seen.add(date)
      // Without quotes, the text would end up in the wrong columns.
      if (row.length > header.length) throw new Error(`The program has too many commas on ${date}. Put text with commas in quotes.`)
      const named = (row[weekday] ?? '').trim().slice(0, 3).toLowerCase()
      const actual = formatDate(date).slice(0, 3)
      if (named && named !== actual.toLowerCase()) throw new Error(`The program says ${date} is ${row[weekday]}, but it is ${actual}`)
      if (!row[at.session]?.trim()) throw new Error(`The program has no session name on ${date}`)
      const type = typeFrom(row[at.type])
      if (!type) throw new Error(`The program has an unknown type on ${date}: "${row[at.type] ?? ''}"`)
      return {
        date,
        session: row[at.session]!.trim(),
        // The screen has its own labels, so drop the ones written in the file.
        goal: (row[at.goal] ?? '').replace(/^Goal:\s*/, ''),
        minimum: (row[at.minimum] ?? '').replace(/^Minimum:\s*/, ''),
        ...(bare !== -1 && { minimumExercise: (row[bare] ?? '').trim() }),
        ...(row[short]?.trim() && { shortName: row[short]!.trim() }),
        type,
        exercises: parsePlan((row[exercises] ?? '').split(/[;\n]/)),
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function isDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  // 31 February would quietly become a day in March.
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date)
}

/** Whether something read from the log can be shown as a day's plan. */
export function isProgramDay(value: unknown): value is ProgramDay {
  const day = value as Partial<ProgramDay> | null | undefined
  return (
    [day?.date, day?.session, day?.goal, day?.minimum].every((field) => typeof field === 'string') &&
    TRAINING_TYPES.includes(day!.type!) &&
    Array.isArray(day!.exercises) &&
    day!.exercises.every((exercise) => typeof exercise?.name === 'string')
  )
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

/** "15th" */
function ordinal(day: number): string {
  return day + (day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th')
}

const monthOf = (at: Date) => at.toLocaleDateString('en-GB', { month: 'short' })

/** "Tue 15th Dec", which is how every date in the app is written, with its year if that is not this one. */
export function formatDate(date: string, today = localDate(new Date())): string {
  const at = atNoon(date)
  return withYear(`${at.toLocaleDateString('en-GB', { weekday: 'short' })} ${ordinal(at.getDate())} ${monthOf(at)}`, date, today)
}

/** From this many days on, months say enough. */
const MONTHS_FROM = 20 * 7
const count = (number: number, unit: string) => (number === 0 ? [] : [`${number} ${unit}${number === 1 ? '' : 's'}`])

/** Whole calendar months from one day to a later one. */
function monthsBetween(from: string, to: string): number {
  const [a, b] = [atNoon(from), atNoon(to)]
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0)
}

/**
 * How far a day is from today, coarser the further it is: "Tomorrow", "+3 days", "+1 week, 3 days",
 * "7 months ago", "2 years, 2 months ago".
 */
export function fromToday(date: string, today: string): string {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  const months = days > 0 ? monthsBetween(today, date) : monthsBetween(date, today)
  const parts =
    Math.abs(days) < MONTHS_FROM
      ? [...count(Math.floor(Math.abs(days) / 7), 'week'), ...count(Math.abs(days) % 7, 'day')]
      : [...count(Math.floor(months / 12), 'year'), ...count(months % 12, 'month')]
  return days > 0 ? `+${parts.join(', ')}` : `${parts.join(', ')} ago`
}

/** With the year, where it is not this one. */
const withYear = (text: string, date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`)

/** For under a chart, where the day of the week says nothing. */
export const axisDate = (date: string, today: string) => withYear(`${ordinal(atNoon(date).getDate())} ${monthOf(atNoon(date))}`, date, today)
