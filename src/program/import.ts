import { parseProgram, type ProgramDay } from './program'
import type { Source } from './current'

export interface Change {
  date: string
  before?: ProgramDay
  after?: ProgramDay
}

export interface Preview {
  source: Source
  days: ProgramDay[]
  /** Only from today on, because earlier days belong to the log. */
  changes: Change[]
}

/** Text copied from a chat may have its code block marks, or words around them. */
export function cleanCsv(text: string): string {
  const block = /```[^\n]*\n([\s\S]*?)```/.exec(text)
  return (block?.[1] ?? text).trim() + '\n'
}

/**
 * Checks a new program and says what it would change. Throws with the reason if it cannot be used.
 * If it starts later, the days until then stay as they are now, or as in `kept`.
 */
export function previewProgram(name: string, text: string, current: ProgramDay[], today: string, todayIsKept: boolean, kept?: ProgramDay[]): Preview {
  // The mark for a letter that was not UTF-8, such as × from an old spreadsheet.
  if (text.includes('\uFFFD')) throw new Error('Some characters in the file are damaged. Save it as CSV UTF-8.')
  const csv = cleanCsv(text)
  const isOpen = ({ date }: ProgramDay) => date > today || (date === today && !todayIsKept)
  const all = parseProgram(csv)
  if (all.length === 0) throw new Error('The program has no days')
  if (!all.some(({ date }) => date >= today)) throw new Error('Every day in this program is in the past')
  const first = all[0]!.date
  const until = (kept ?? current).filter((day) => isOpen(day) && day.date < first)
  const days = [...until, ...all].filter(isOpen)
  const before = new Map(current.filter(isOpen).map((day) => [day.date, day]))
  const after = new Map(days.map((day) => [day.date, day]))
  const changes = [...new Set([...before.keys(), ...after.keys()])]
    .sort()
    .map((date): Change => ({ date, before: before.get(date), after: after.get(date) }))
    .filter((change) => JSON.stringify(change.before) !== JSON.stringify(change.after))
  return { source: { name, csv, ...(until.length > 0 && { kept: until }) }, days, changes }
}
