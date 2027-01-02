import settings from '../settings.json'
import { isExercise, isTick, isWhole, type HeartCurve, type LogContents, type LogEntry, type WatchDetails } from '../log/log'
import { isOld } from '../log/oldLogs'
import { minutesOf } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { schedule } from '../program/state'
import { localDate, type TrainingType, addDays } from '../program/program'
import { counts } from './activity'
import { programProgress } from '../log/history'
import { minimumMissing } from './minimumWork'

/** How each kind of workout is shown. Kinds that are not listed, such as walking, do not count. */
export type Counts = Record<string, { label: string; type: TrainingType; distance: boolean }>

export interface WatchWorkout {
  kind: string
  /** ISO 8601. */
  start: string
  /** Where it was done, if known. The phone can be in another time zone by now. */
  date?: string
  seconds: number
  metres?: number
  heartRate?: number
  maxHeartRate?: number
  curve?: HeartCurve
  source?: 'garmin'
}

const pad = (value: number) => String(value).padStart(2, '0')

/** 1651 seconds as "27:31", or "1:05:00" from an hour. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds)
  const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
}

/** The workout as one readable line. */
function textOf({ kind, seconds, metres, heartRate }: WatchDetails, { label }: { label: string }): string {
  return [
    metres ? `${label} ${kind === 'rowingMachine' ? `${metres} m` : `${(metres / 1000).toFixed(2)} km`}` : label,
    formatDuration(seconds),
    ...(metres && kind.startsWith('running') ? [`${formatDuration(seconds / (metres / 1000))}/km`] : []),
    ...(heartRate ? [`avg HR ${heartRate}`] : []),
  ].join(' · ')
}

/** A log entry for a workout, or undefined if its kind does not count. */
export function workoutEntry(workout: WatchWorkout, counts: Counts, now: Date): LogEntry | undefined {
  const { kind, start, seconds, metres = 0, heartRate, maxHeartRate, curve, source } = workout
  const counted = Object.hasOwn(counts, kind) ? counts[kind] : undefined
  if (!counted) return undefined
  const watch: WatchDetails = { kind, seconds: Math.round(seconds) }
  // Under 100 metres is noise, and would give a meaningless pace.
  if (counted.distance && metres >= 100) watch.metres = Math.round(metres)
  if (heartRate) watch.heartRate = Math.round(heartRate)
  if (maxHeartRate) watch.maxHeartRate = maxHeartRate
  if (curve) watch.curve = curve
  if (source) watch.source = source
  return {
    // From the start time, so the same workout is never logged twice.
    id: `watch-${new Date(start).toISOString()}`,
    date: workout.date ?? localDate(new Date(start)),
    logged_at: now.toISOString(),
    raw_text: textOf(watch, counted),
    watch,
  }
}

const NEAR = 2 * 60_000
const startOf = (id: string) => Date.parse(id.slice('watch-'.length))

/** The same workout can start a few seconds later according to the other source, so it gets the id it already has in the log. */
export function withKnownIds(all: LogEntry[], seenIds: ReadonlySet<string>): LogEntry[] {
  const found = [...new Map(all.map((entry) => [entry.id, entry])).values()]
  const exact = new Set(found.flatMap(({ id }) => (seenIds.has(id) ? id : [])))
  const others = [...seenIds].filter((id) => id.startsWith('watch-') && !exact.has(id))
  return found.map((entry) => {
    if (exact.has(entry.id)) return entry
    const distance = (id: string) => Math.abs(startOf(id) - startOf(entry.id))
    const nearest = others.filter((id) => distance(id) <= NEAR).sort((a, b) => distance(a) - distance(b))[0]
    if (!nearest) return entry
    // Two short workouts right after each other must not both become the same one.
    others.splice(others.indexOf(nearest), 1)
    return { ...entry, id: nearest }
  })
}

/** Undefined if there is nothing better in the new reading. */
function combined(logged: WatchDetails, found: WatchDetails): WatchDetails | undefined {
  if (found.source === 'garmin') {
    const { heartRate, maxHeartRate, curve } = logged
    return { ...(heartRate && { heartRate }), ...(maxHeartRate && { maxHeartRate }), ...(curve && { curve }), ...found }
  }
  // Garmin's own numbers stay. Only the heart rate through the workout is not among them.
  if (logged.source === 'garmin') return found.curve && { ...(found.maxHeartRate && { maxHeartRate: found.maxHeartRate }), ...logged, curve: found.curve }
  // A detail missing from a later reading was probably just unreadable, so the fuller entry stays.
  const isFuller = logged.kind === found.kind && Object.keys(logged).some((key) => !(key in found))
  return isFuller ? undefined : found
}
const isSame = (a: WatchDetails, b: WatchDetails) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) => JSON.stringify(value) === JSON.stringify(b[key as keyof WatchDetails]))

/**
 * What to add to the log. A deleted workout stays deleted. One already logged is replaced when it
 * has changed: distance and heart rate can arrive later, and its kind can be corrected.
 */
export function newEntries(found: LogEntry[], { entries, seenIds }: LogContents): LogEntry[] {
  return withKnownIds(found, seenIds).flatMap((entry) => {
    const logged = entries.find(({ id }) => id === entry.id)
    if (!logged) return seenIds.has(entry.id) ? [] : entry
    const watch = logged.watch ? combined(logged.watch, entry.watch!) : entry.watch!
    if (!watch || (logged.watch && isSame(logged.watch, watch))) return []
    // The RPE and notes were typed by the user. The day stays as well, also if the phone is in another time zone by now.
    return { ...entry, watch, raw_text: textOf(watch, counts[watch.kind]!), date: logged.date, ...(logged.exercise && { exercise: logged.exercise }) }
  })
}

interface DayProgress {
  /** 0 to 1, for the ring. */
  done: number
  /** Whole minutes from the watch or typed in, if there are any. */
  minutes?: number
  /** The time is there, but this of the day's minimum exercise is not in the log. */
  missing?: string
}

/** Days before this keep the rule they were logged under, so history does not change. */
const OWN_TIME_FROM = '2027-01-01'
/** Days before this needed the minutes as well, and stay so. */
const WHOLE_FROM = OWN_TIME_FROM

/** Only the watch, a time typed for a whole workout, or the owner's tick. Exercises say nothing about the time. */
function timedProgress(entries: LogEntry[], minimumMinutes: number): DayProgress {
  const minutes = wholeMinutes(
    Math.max(
      sum(entries.map(({ watch }) => (watch?.seconds ?? 0) / 60)),
      sum(entries.filter(({ summary }) => summary).map(({ exercise }) => minutesOf(exercise?.time) ?? 0)),
    ),
  )
  const isTicked = entries.some(({ minimum }) => minimum)
  const plan = schedule.value.find(({ date }) => date === entries[0]!.date)
  // The whole session is more than its minimum, however long the watch says it took.
  const isWhole = !!plan && plan.date >= WHOLE_FROM && programProgress(plan, entries).done
  const done = isTicked || isWhole ? 1 : Math.min(1, minutes / minimumMinutes)
  const missing = !isTicked && !isWhole && done === 1 ? minimumMissing(plan, entries) : undefined
  // Not all of the ring, until the work is there too.
  if (missing) return { done: 0.75, minutes, missing }
  // After a tick, a shorter time on record is not how long it was.
  return minutes > 0 && (done < 1 || minutes >= minimumMinutes) ? { done, minutes } : { done }
}

/** Brought in well after the day, from the watch's history. */
const cameLate = ({ watch, date, logged_at }: LogEntry) => !!watch && logged_at.slice(0, 10) > addDays(date, settings.watch.daysToCheck)

/**
 * For the older days. The watch, or a workout typed in as a whole, says how long the training took. Exercises are only
 * parts of it. Without either, an exercise without a readable time counts as done, because there is no
 * telling how long it took. Times of the same workout overlap, so the longest is used, not the sum.
 */
export function dayProgress(entries: LogEntry[], minimumMinutes: number): DayProgress {
  if (entries.some(({ date }) => date >= OWN_TIME_FROM)) return timedProgress(entries, minimumMinutes)
  // A watch workout brought in later, such as a short warm-up, must not undo a day that was done by what was typed.
  if ((entries.some(isOld) && entries.some(({ watch }) => watch)) || entries.some(cameLate)) {
    const typed = dayProgress(entries.filter(({ watch }) => !watch), minimumMinutes)
    const both = progressBefore(entries, minimumMinutes)
    return typed.done > both.done ? { ...both, done: typed.done } : both
  }
  return progressBefore(entries, minimumMinutes)
}

function progressBefore(entries: LogEntry[], minimumMinutes: number): DayProgress {
  // What the app read from old words later must not change a day that was done.
  const typedOf = ({ exercise, fromWords }: LogEntry) => (fromWords ? undefined : exercise)
  const ticked = entries.some(isTick)
  const exercises = entries.filter(isExercise)
  // Next to a whole workout, a time in old free text is worth reading. Alone, such an entry is a done day.
  const typedMinutes = (list: LogEntry[]) =>
    sum(list.map((entry) => minutesOf((typedOf(entry) ?? (hasSummary ? exerciseOf(entry) : undefined))?.time) ?? 0))
  const hasSummary = entries.some(isWhole)
  const isTimed = (entry: LogEntry) => minutesOf(typedOf(entry)?.time) !== undefined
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
    const { time = '', distance, calories } = exercise ?? {}
    const isPlain = /^[\d.,]+$/.test(time)
    return [{ label: 'Time', value: time, ...(isPlain && { unit: 'min' }) }, ...(distance ? [{ label: 'Distance', value: distance }] : []), ...(calories ? [{ label: 'Calories', value: calories }] : [])]
  }
  const { kind, seconds, metres, heartRate } = watch
  const stats: ReturnType<typeof summaryStats> = [{ label: 'Time', value: formatDuration(seconds) }]
  if (metres) stats.push({ label: 'Distance', ...(kind === 'rowingMachine' ? { value: String(metres), unit: 'm' } : { value: (metres / 1000).toFixed(2), unit: 'km' }) })
  if (metres && kind.startsWith('running')) stats.push({ label: 'Pace', value: formatDuration(seconds / (metres / 1000)), unit: '/km' })
  if (heartRate) stats.push({ label: 'Average heart rate', value: String(heartRate), unit: 'bpm' })
  return stats
}

/** Whether the day's minimum is reached. Until it is, today's plan can still be changed. */
export const isDayDone = (entries: LogEntry[], date: string, minimumMinutes: number) =>
  dayProgress(entries.filter((entry) => entry.date === date), minimumMinutes).done === 1
