import type { LogContents, LogEntry, WatchDetails } from '../log/log'
import { localDate } from '../program/program'

/** How each kind of workout is shown. Kinds that are not listed, such as walking, do not count. */
export type Counts = Record<string, { label: string; distance: boolean }>

export interface WatchWorkout {
  kind: string
  /** ISO 8601. */
  start: string
  seconds: number
  metres?: number
  heartRate?: number
}

const pad = (value: number) => String(value).padStart(2, '0')

/** 1651 seconds as "27:31", or "1:05:00" from an hour. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds)
  const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
}

/** A log entry for a workout, or undefined if its kind does not count. */
export function workoutEntry(workout: WatchWorkout, counts: Counts, now: Date): LogEntry | undefined {
  const { kind, start, seconds, metres = 0, heartRate } = workout
  const counted = Object.hasOwn(counts, kind) ? counts[kind] : undefined
  if (!counted) return undefined
  const watch: WatchDetails = { kind, seconds: Math.round(seconds) }
  const parts = [counted.label]
  // Under 100 metres is noise, and would give a meaningless pace.
  if (counted.distance && metres >= 100) {
    watch.metres = Math.round(metres)
    parts[0] += ` ${(metres / 1000).toFixed(2)} km`
  }
  parts.push(formatDuration(seconds))
  if (watch.metres && kind.startsWith('running')) parts.push(`${formatDuration(seconds / (metres / 1000))}/km`)
  if (heartRate) {
    watch.heartRate = Math.round(heartRate)
    parts.push(`avg HR ${watch.heartRate}`)
  }
  return {
    // From the start time, so the same workout is never logged twice.
    id: `watch-${new Date(start).toISOString()}`,
    date: localDate(new Date(start)),
    logged_at: now.toISOString(),
    raw_text: parts.join(' · '),
    watch,
  }
}

/** A detail missing from a later reading was probably just unreadable, so the fuller entry stays. */
const keepsDetails = (logged: LogEntry, entry: LogEntry) =>
  logged.watch?.kind !== entry.watch?.kind || Object.keys(logged.watch ?? {}).every((key) => key in (entry.watch ?? {}))

/**
 * What to add to the log. A deleted workout stays deleted. One already logged is replaced when it
 * has changed: distance and heart rate can arrive later, and its kind can be corrected.
 */
export function newEntries(found: LogEntry[], { entries, seenIds }: LogContents): LogEntry[] {
  const unique = new Map(found.map((entry) => [entry.id, entry]))
  return [...unique.values()].filter((entry) => {
    const logged = entries.find(({ id }) => id === entry.id)
    if (!logged) return !seenIds.has(entry.id)
    return logged.raw_text !== entry.raw_text && keepsDetails(logged, entry)
  })
}

export interface DayProgress {
  /** 0 to 1, for the ring. */
  done: number
  /** Whole minutes from the watch, if it recorded any. */
  minutes?: number
}

/** Something typed in counts as done, because it has no reliable time. */
export function dayProgress(entries: LogEntry[], minimumMinutes: number): DayProgress {
  const timed = entries.flatMap(({ watch }) => watch?.seconds ?? [])
  const minutes = Math.floor(timed.reduce((sum, seconds) => sum + seconds, 0) / 60)
  const done = entries.length > timed.length ? 1 : Math.min(1, minutes / minimumMinutes)
  return timed.length > 0 ? { done, minutes } : { done }
}
