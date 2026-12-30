import { formatExercise, parseExercise, tidy, type Exercise } from './exercise'

/** What the watch recorded, kept as numbers for later use. */
export interface WatchDetails {
  kind: string
  seconds: number
  metres?: number
  heartRate?: number
}

export interface LogEntry {
  id: string
  /** The training day, YYYY-MM-DD in phone local time. */
  date: string
  /** When it was saved, ISO 8601 in UTC. */
  logged_at: string
  /** The entry as one readable line: what was typed, or a summary of the watch's workout. */
  raw_text: string
  /** Only on entries that came from the watch. */
  watch?: WatchDetails
  /** The typed fields. With `watch`, only the RPE and notes added to it, and no name. */
  exercise?: Exercise
  /** The planned exercise this was logged from, as one line. */
  planned?: string
  /** The first free text of an entry from before the log had fields, once it has been edited. */
  original_text?: string
  /** The whole workout typed in by hand, for when the watch has none. Its time is in `exercise`. */
  summary?: true
  /** A plain tick for the daily minimum. */
  minimum?: true
}

export interface LogContents {
  entries: LogEntry[]
  /** Lines that could not be read. They stay in the file. */
  unreadable: number
  /** Every id ever saved, including deleted entries. */
  seenIds: Set<string>
}

export function createEntry(id: string, date: string, now: Date, typed: Exercise): LogEntry {
  const exercise = tidy(typed)
  return { id, date, logged_at: now.toISOString(), raw_text: formatExercise(exercise), exercise }
}

/** An edited entry keeps its id, day and first save time. The watch's own summary cannot be changed. */
export function editEntry(entry: LogEntry, typed: Exercise): LogEntry {
  const exercise = tidy(typed)
  if (entry.watch) return { ...entry, exercise }
  const edited = { ...entry, exercise, raw_text: formatExercise(exercise) }
  if (entry.exercise) return edited
  // Free text is only rewritten if something was changed, and is kept even then.
  if (edited.raw_text === formatExercise(parseExercise(entry.raw_text))) return entry
  return { ...edited, original_text: entry.raw_text }
}

/*
 * The file has one JSON object per line: an entry, or { "deleted": id }. It is only ever
 * added to: a later entry with the same id replaces the earlier one.
 * Each addition starts with a line break, so a line cut short by a crash cannot damage the next one.
 */
export const encodeEntries = (entries: LogEntry[]) => entries.map((entry) => `\n${JSON.stringify(entry)}`).join('')
export const encodeDeletion = (id: string) => `\n${JSON.stringify({ deleted: id })}`

export function decodeLog(text: string): LogContents {
  const entries = new Map<string, LogEntry>()
  const seenIds = new Set<string>()
  let unreadable = 0
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const value = parseLine(line)
    if (isEntry(value)) {
      entries.set(value.id, value)
      seenIds.add(value.id)
    } else if (typeof value?.deleted === 'string') entries.delete(value.deleted)
    else unreadable++
  }
  return { entries: [...entries.values()], unreadable, seenIds }
}

function parseLine(line: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(line)
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

function isEntry(value: unknown): value is LogEntry {
  const entry = value as Partial<Record<keyof LogEntry, unknown>> | undefined
  return [entry?.id, entry?.date, entry?.logged_at, entry?.raw_text].every((field) => typeof field === 'string')
}
