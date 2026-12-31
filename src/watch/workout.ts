import { isExercise, isTick, isWhole, type HeartCurve, type LogContents, type LogEntry, type WatchDetails } from '../log/log'
import { minutesOf } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { localDate, type TrainingType } from '../program/program'

/** How each kind of workout is shown. Kinds that are not listed, such as walking, do not count. */
export type Counts = Record<string, { label: string; type: TrainingType; distance: boolean }>

export interface WatchWorkout {
  kind: string
  /** ISO 8601. */
  start: string
  seconds: number
  metres?: number
  heartRate?: number
  maxHeartRate?: number
  curve?: HeartCurve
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
  const { kind, start, seconds, metres = 0, heartRate, maxHeartRate, curve } = workout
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
  if (curve) Object.assign(watch, { maxHeartRate, curve })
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
  return [...unique.values()].flatMap((entry) => {
    const logged = entries.find(({ id }) => id === entry.id)
    if (!logged) return seenIds.has(entry.id) ? [] : entry
    if (JSON.stringify(logged.watch) === JSON.stringify(entry.watch) || !keepsDetails(logged, entry)) return []
    // The RPE and notes were typed by the user. The day stays as well, also if the phone is in another time zone by now.
    return { ...entry, date: logged.date, ...(logged.exercise && { exercise: logged.exercise }) }
  })
}

export interface DayProgress {
  /** 0 to 1, for the ring. */
  done: number
  /** Whole minutes from the watch or typed in, if there are any. */
  minutes?: number
}

/**
 * The watch, or a workout typed in as a whole, says how long the training took. Exercises are only
 * parts of it. Without either, an exercise without a readable time counts as done, because there is no
 * telling how long it took. Times of the same workout overlap, so the longest is used, not the sum.
 */
export function dayProgress(entries: LogEntry[], minimumMinutes: number): DayProgress {
  const ticked = entries.some(isTick)
  const exercises = entries.filter(isExercise)
  // Next to a whole workout, a time in old free text is worth reading. Alone, such an entry is a done day.
  const typedMinutes = (list: LogEntry[]) =>
    sum(list.map((entry) => minutesOf((entry.exercise ?? (hasSummary ? exerciseOf(entry) : undefined))?.time) ?? 0))
  const hasSummary = entries.some(isWhole)
  const isTimed = ({ exercise }: LogEntry) => minutesOf(exercise?.time) !== undefined
  const hasTime = hasSummary || exercises.some(isTimed)
  const isUntimed = !hasSummary && !exercises.every(isTimed)
  const minutes = wholeMinutes(
    Math.max(
      sum(entries.map(({ watch }) => (watch?.seconds ?? 0) / 60)),
      typedMinutes(entries.filter(({ summary }) => summary)),
      typedMinutes(exercises),
    ),
  )
  const done = ticked || isUntimed ? 1 : Math.min(1, minutes / minimumMinutes)
  // Without a whole workout, a finished day such as lifting with a short plank was longer than its times say.
  const isKnown = hasTime && (hasSummary || done < 1 || minutes >= minimumMinutes)
  return isKnown ? { done, minutes } : { done }
}

/** To the second first, because thirds of a minute can add up to 14.99999 instead of 15. */
const wholeMinutes = (minutes: number) => Math.floor(Math.round(minutes * 60) / 60)

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export const summaryTitle = ({ watch, exercise }: LogEntry, counts: Counts) =>
  (watch ? counts[watch.kind]?.label : exercise?.name) ?? 'Workout'

/** The numbers of a whole workout, most important first. */
export function summaryStats({ watch, exercise }: LogEntry): { label: string; value: string; unit?: string }[] {
  if (!watch) {
    const { time = '', distance } = exercise ?? {}
    const isPlain = /^[\d.,]+$/.test(time)
    return [{ label: 'Time', value: time, ...(isPlain && { unit: 'min' }) }, ...(distance ? [{ label: 'Distance', value: distance }] : [])]
  }
  const { kind, seconds, metres, heartRate } = watch
  const stats: ReturnType<typeof summaryStats> = [{ label: 'Time', value: formatDuration(seconds) }]
  if (metres) stats.push({ label: 'Distance', value: (metres / 1000).toFixed(2), unit: 'km' })
  if (metres && kind.startsWith('running')) stats.push({ label: 'Pace', value: formatDuration(seconds / (metres / 1000)), unit: '/km' })
  if (heartRate) stats.push({ label: 'Average heart rate', value: String(heartRate), unit: 'bpm' })
  return stats
}
