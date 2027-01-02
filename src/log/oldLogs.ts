import { parseCsv } from '../csv'
import { isDate } from '../program/program'
import { EXERCISE_FIELDS, minutesOf, properName, type Exercise } from './exercise'
import { curatedName, libraryNames, weightedName } from './library'
import { byDate, createEntry, isExercise, type LogContents, type LogEntry } from './log'
import { partId, setsApart, wholeId } from './sets'

/*
 * Workouts from before the app, in any shape: the user's own AI app turns them into a table, asking what is unclear,
 * and the app checks that table and adds it to past days. It only ever adds, and knows its own rows by their id.
 */

const ALL = ['date', ...EXERCISE_FIELDS.map((field) => (field === 'name' ? 'exercise' : field))]
/** What a row's id is made from. Calories came later, and only add to it where a row has them. */
const FIELDS = ALL.filter((field) => field !== 'calories')
const COLUMNS = [...ALL, 'circuit', 'original']
/** Tables from before circuits or calories have no column for them. */
const REQUIRED = [...FIELDS, 'original']
const ID = 'old-'
export const isOld = ({ id }: LogEntry) => id.startsWith(ID)

/** The same row gives the same id, so a file that is added twice adds nothing the second time. */
function hash(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (const char of text) {
    const code = char.codePointAt(0)!
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (b >>> 0).toString(36) + (a >>> 0).toString(36)
}

const NUMBER = String.raw`\d+(?:\.\d+)?`
const RANGE = new RegExp(`^${NUMBER}(?:\\s*[–-]\\s*${NUMBER})?$`)
const CHECKS: Partial<Record<keyof Exercise, [fits: (text: string) => boolean, should: string]>> = {
  sets: [(text) => /^\d+$/.test(text), 'a whole number'],
  // A list of sets is taken apart below.
  reps: [(text) => /^\d+(\s*,\s*\d+)*$/.test(text), 'a whole number, such as 5, or a list such as 5,5,4 for sets that differ'],
  weight: [(text) => RANGE.test(text), 'kilograms as a number only, such as 62.5'],
  time: [(text) => minutesOf(text) !== undefined, 'minutes, or like 7:30'],
  distance: [(text) => new RegExp(`^${NUMBER}\\s*(km|m|cal)$`).test(text), 'a number with km or m'],
  calories: [(text) => new RegExp(`^${NUMBER}$`).test(text), 'a number only, such as 45'],
  rpe: [(text) => RANGE.test(text) && Number(text.split(/[–-]/).at(-1)) <= 10, 'a number from 1 to 10'],
}

interface OldLog {
  /** Those to add. */
  entries: LogEntry[]
  /** The ids of earlier rows that a corrected table no longer has. */
  gone: string[]
  /** The order of the days that changed, as their ids. */
  orders: [date: string, ids: string[]][]
  /** Days that were added before and are not in this table, but may be the day `to` in it, if their date was wrong. */
  moved: { date: string; to: string; ids: string[] }[]
  /** How many of the entries were taken out before. */
  returned: number
  /** Days that were added before and are different now. */
  changed: string[]
  /** What must be put right first. Nothing is added until then. */
  problems: string[]
  /** Days that already have something typed in the app's own log, which are left alone. */
  taken: string[]
  /** Names that are not in the list. */
  unknown: string[]
  /** How many were added before and were deleted since. They stay out. */
  out: number
  /** How many were added before. */
  known: number
}

/** The old day that a new one seems to be, with its date put right. The same routine on two days is common, so there must be no other like it, and a reason to think of that date. */
function movedDays(table: Map<string, LogEntry[]>, others: Map<string, LogEntry[]>, before: ReadonlyMap<string, unknown>): OldLog['moved'] {
  const like = (days: [string, LogEntry[]][]) => {
    const found = new Map<string, [string, LogEntry[]][]>()
    for (const day of days) {
      const key = day[1].map(({ raw_text }) => raw_text).sort().join('\n')
      found.set(key, [...(found.get(key) ?? []), day])
    }
    return found
  }
  const now = like([...table])
  const [first, last] = [[...table.keys()].sort()[0]!, [...table.keys()].sort().at(-1)!]
  return [...like([...others])].flatMap(([key, olds]) => {
    const news = now.get(key) ?? []
    if (olds.length !== 1 || news.length !== 1 || before.has(news[0]![0])) return []
    const [[date, entries]] = olds as [[string, LogEntry[]]]
    const [year, month, day] = date.split('-')
    const to = news[0]![0]
    const isSlip = to.slice(5) === date.slice(5) || to === `${year}-${day}-${month}` || (date > first && date < last)
    return isSlip ? [{ date, to, ids: entries.map(({ id }) => id) }] : []
  })
}

/**
 * A day that was added before becomes what the table says now, but a row that stayed the same keeps what was changed in
 * the app. Whole days that were logged in the app are left alone.
 */
export function readOldLog(text: string, log: Pick<LogContents, 'entries' | 'seenIds'>, today: string): OldLog {
  const result: OldLog = { entries: [], gone: [], orders: [], moved: [], returned: 0, out: 0, changed: [], problems: [], taken: [], unknown: [], known: 0 }
  // An answer that was copied whole may have the marks of a code block, or words around it.
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const isHead = (line: string) => /^"?date"?\s*,\s*"?[a-z]+"?\s*(,|$)/i.test(line.trim())
  // There may be one table for each year.
  const starts = lines.flatMap((line, index) => (isHead(line) ? [index] : []))
  if (starts.length === 0) return { ...result, problems: [`There is no table in this. Its first line must be: ${COLUMNS.join(',')}`] }
  const ranges = starts.map((start) => {
    const end = lines.findIndex((line, index) => index > start && (line.trim().startsWith('```') || isHead(line)))
    return [start, end < 0 ? lines.length : end] as const
  })
  // Left out without a word, they would be missed, or seem to have been taken out of their day.
  const loose = lines.filter((line, index) => /^"?\d{4}-\d\d-\d\d"?\s*,/.test(line.trim()) && !ranges.some(([from, to]) => index >= from && index < to))
  if (loose.length > 0) return { ...result, problems: [`${loose.length} ${loose.length === 1 ? 'row stands' : 'rows stand'} outside the table, from "${loose[0]!.trim().slice(0, 40)}". Every block must begin with the first line, or all rows must be in one.`] }
  const tables = ranges.map(([from, to]) => parseCsv(lines.slice(from, to).join('\n')))
  const namesOf = (head: string[] = []) => head.map((name) => name.trim().toLowerCase())
  const names = namesOf(tables[0]![0])
  if (tables.some(([head]) => namesOf(head).join() !== names.join())) return { ...result, problems: ['There are several tables in this, and their first lines differ.'] }
  // Two versions of the same days would both be added.
  const datesIn = tables.map(([, ...rest]) => new Set(rest.map((cells) => cells[names.indexOf('date')]?.trim() ?? '').filter(Boolean)))
  const twice = [...new Set(datesIn.flatMap((dates, index) => [...dates].filter((date) => datesIn.some((other, at) => at > index && other.has(date)))))]
  if (twice.length > 0) return { ...result, problems: [`${twice.slice(0, 5).join(', ')}${twice.length > 5 ? ` and ${twice.length - 5} more days` : ''} ${twice.length === 1 ? 'is' : 'are'} in more than one table. Keep only the last version, with each day in one table.`] }
  const rows = tables.flatMap(([, ...rest]) => rest)
  const missing = REQUIRED.filter((name) => !names.includes(name))
  if (missing.length > 0) return { ...result, problems: [`The first line has no column ${missing.join(', ')}.`] }

  const own = new Set(log.entries.filter((entry) => !isOld(entry) && (isExercise(entry) || entry.summary || entry.program || entry.minimum)).map(({ date }) => date))
  /** Those of each day that are still there. */
  const before = new Map<string, Set<string>>()
  for (const entry of log.entries) if (isOld(entry)) before.set(entry.date, (before.get(entry.date) ?? new Set()).add(entry.id))
  const table = new Map<string, LogEntry[]>()
  const seen = new Map<string, number>()
  const unknown = new Set<string>()
  const taken = new Set<string>()
  rows.forEach((cells, index) => {
    if (cells.every((cell) => !cell.trim())) return
    const at = (name: string) => cells[names.indexOf(name)]?.trim() ?? ''
    const date = at('date')
    const where = `Row ${index + 1} (${[date, at('exercise')].filter(Boolean).join(', ')})`
    const problem = (what: string) => result.problems.push(`${where}: ${what}`)
    if (cells.length !== names.length) return problem(`has ${cells.length} cells instead of ${names.length}. A cell with a comma needs quotes.`)
    if (!isDate(date)) return problem('the date must be a real day, written like 2024-03-18.')
    if (date < '1950') return problem('the year cannot be right.')
    if (date >= today) return problem(`the date must be before today, ${today}.`)
    if (!at('exercise')) return problem('there is no exercise.')
    const name = properName(at('exercise'))
    // With a weight added, it is another exercise.
    const exercise: Exercise = { name: Number.parseFloat(at('weight')) > 0 ? weightedName(name) : name }
    let isRight = true
    for (const field of EXERCISE_FIELDS.slice(1)) {
      const value = at(field)
      if (!value) continue
      const [fits, should] = CHECKS[field] ?? []
      if (fits && !fits(value)) {
        problem(`${field} is "${value}", but must be ${should}.`)
        isRight = false
      }
      exercise[field] = value
    }
    if (!isRight) return
    const parts = setsApart(exercise)
    if (parts[0]!.reps?.includes(',')) return problem(`sets is ${exercise.sets}, but reps lists ${exercise.reps!.split(',').length}.`)
    // As written, because what the app makes of a name can change.
    // A row without a circuit keeps the id it had before there were any.
    const circuit = at('circuit')
    const row = JSON.stringify([...FIELDS.map(at), ...(circuit ? [circuit] : []), ...(at('calories') ? [`${at('calories')} cal`] : [])])
    const count = (seen.get(row) ?? 0) + 1
    seen.set(row, count)
    const id = `${ID}${date}-${hash(`${row}${count}`)}`
    if (own.has(date)) return void taken.add(date)
    const original = at('original')
    // As if it was saved on that day, so that it does not undo a best that was typed in since.
    const lines = parts.map((part, at): LogEntry => ({ ...createEntry(partId(id, at), date, new Date(`${date}T12:00:00Z`), part), ...(original && { original_text: original }), ...(at > 0 && { extra: true as const }), ...(circuit && { circuit: `${ID}${date}-${circuit}` }) }))
    table.set(date, [...(table.get(date) ?? []), ...lines])
  })
  for (const [date, entries] of table) {
    const there = before.get(date)
    const gone = [...(there ?? [])].filter((id) => !entries.some((entry) => entry.id === id))
    // A row that is missing but was there once was deleted in the app, unless more of the day is different.
    // A later line of a list is as old as the line it is part of.
    const isSame = !!there && gone.length === 0 && entries.every(({ id }) => log.seenIds.has(wholeId(id) ?? id))
    const fresh = isSame ? [] : entries.filter(({ id }) => !there?.has(id))
    if (there && !isSame) {
      result.changed.push(date)
      result.orders.push([date, entries.map(({ id }) => id)])
    }
    result.returned += fresh.filter(({ id }) => log.seenIds.has(id)).length
    result.gone.push(...gone)
    result.entries.push(...fresh)
    const known = entries.filter(({ id }) => there?.has(id)).length
    result.known += known
    result.out += entries.length - fresh.length - known
    for (const { exercise } of fresh) if (!curatedName(exercise!.name)) unknown.add(exercise!.name)
  }
  result.moved = movedDays(table, byDate(log.entries.filter((entry) => isOld(entry) && !table.has(entry.date) && !taken.has(entry.date))), before)
  return { ...result, changed: result.changed.sort(), taken: [...taken].sort(), unknown: [...unknown].sort() }
}

/** What the AI app is asked, to paste before the old logs. */
export const oldLogRequest = (today: string) => `I have old workout logs with messy, mixed formatting. Help me turn them into one clean table that my training app Quarter can import. I will paste or attach the logs after this message.

How to work
- Read everything first. Then ask me about whatever is unclear, a few questions at a time, and the ones that settle the most rows first. Ask as many as you need.
- Never guess a date, a weight, a unit or what an exercise is. Ask me. If I do not know, leave that cell empty and say so in the notes.
- Once I have answered a question, use the answer for the same case everywhere.
- Before the table, tell me in a few lines what you decided (abbreviations, units, years), so I can correct it.
- Give the table as a CSV file to download, or else in one code block. If it is long, make one file per year. Each can be imported on its own.

The table
- The first line is exactly: ${COLUMNS.join(',')}
- One row for each exercise. If the weight changes between sets, one row for each weight. Keep the order in which it was done.
- Put quotes around a cell that has a comma, and write a quote inside it twice. Leave cells empty that you know nothing about.
- date: like 2024-03-18. Only days before ${today}.
- exercise: a name from the list below, spelled exactly like it. If nothing in it is the same movement, ask me, then use a short name of your own. Tempo, pauses and grips are notes, not part of the name.
- sets: a whole number.
- circuit: for exercises done round after round, the same mark on each of them, such as 1, and another for a second circuit that day. Their sets are the number of rounds. Leave it empty otherwise, and leave their rpe empty.
- reps: of one set, always a single whole number such as 5, never a list or a range. If the sets differ, write one row for each run of the same number: 10,7,7,7,5 is three rows, 1 set of 10, 3 sets of 7 and 1 set of 5. Reps on each side are written once: 8/8 is 8.
- weight: kilograms, only the number. Turn pounds into kilograms, rounded to 0.5. For dumbbells, the weight of one. For a pull-up, chin-up or dip, only what was added, under the name that starts with Weighted. Empty if it was bodyweight.
- time: minutes as a number, or like 7:30. Not the rest between sets.
- distance: with its unit: km or m.
- calories: only the number, as a rowing machine or bike shows it. Calories are not a time.
- rpe: 1 to 10, only if the log says it.
- notes: anything else worth keeping, short.
- original: the exact words of my log that this row came from.
- Only what was done. Leave out what was only planned.

If I come back with a list of rows that the app did not accept, correct those and give me the whole table again.

Exercises
${libraryNames().join(', ')}

My logs:
`
