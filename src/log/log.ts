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
  /** Exactly what was typed, or a summary of the watch's workout. */
  raw_text: string
  /** Only on entries that came from the watch. */
  watch?: WatchDetails
}

export interface LogContents {
  entries: LogEntry[]
  /** Lines that could not be read. They stay in the file. */
  unreadable: number
  /** Every id ever saved, including deleted entries. */
  seenIds: Set<string>
}

/** Splits the box into entries, one per line, skipping blank lines. */
export function createEntries(text: string, date: string, now: Date, newId: () => string): LogEntry[] {
  return text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .map((raw_text) => ({ id: newId(), date, logged_at: now.toISOString(), raw_text }))
}

/*
 * The file has one JSON object per line: an entry, or { "deleted": id }. It is only ever
 * added to: a later entry with the same id replaces the earlier one. Each addition starts with a line break, so a line cut short by a crash cannot
 * damage the next one.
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
