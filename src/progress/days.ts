import { exerciseOf, programProgress } from '../log/history'
import { byDate, isWhole, type LogEntry, isExercise } from '../log/log'
import { addDays, type ProgramDay, type TrainingType } from '../program/program'
import { counts, dayActivity } from '../watch/activity'
import { dayProgress } from '../watch/workout'

/** One day of training, as numbers. Every day from the first to today has one, trained or not. */
export interface TrainedDay {
  date: string
  /** A day that is done counts as the minimum or more. */
  minutes: number
  done: boolean
  /** Minutes times effort (session RPE, Foster 2001). Undefined if any of it has no RPE, and 0 on a day without training. */
  load: number | undefined
  /** Minutes whose effort was typed in, by effort. */
  efforts: { rpe: number; minutes: number }[]
  types: Partial<Record<TrainingType, number>>
  planned?: TrainingType
  /** Done as planned, or anything of the same kind. */
  asPlanned: boolean
  /** The whole planned session was done, not only the minimum. */
  inFull: boolean
}

const average = (list: LogEntry[]) => mean(list.flatMap((entry) => rpeOf(entry) ?? []))
const typeOf = (kind: string): TrainingType => counts[kind]?.type ?? 'conditioning'
const isApart = (type: TrainingType) => type === 'running' || type === 'yoga'

/** The session RPE of a day that was typed on its workouts, as up to version 0.0.25, and what its exercises say. */
export function rpeSoFar(entries: LogEntry[]): { whole?: number; exercises?: number } {
  const watched = entries.filter(({ watch }) => watch)
  // Lifts say nothing about a run or yoga, so with one of those they are not enough for the day.
  const isGym = watched.every(({ watch }) => !isApart(typeOf(watch!.kind)))
  return { whole: average(entries.filter(isWhole)), exercises: isGym ? average(entries.filter((entry) => !isWhole(entry))) : undefined }
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
export const mean = (values: number[]) => (values.length > 0 ? sum(values) / values.length : undefined)

/** "7", "7,5", "7/10" or the middle of "6–7". Undefined if it is not from 0 to 10. */
export function rpeOf(entry: LogEntry): number | undefined {
  const match = /(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?/.exec((entry.exercise ?? exerciseOf(entry))?.rpe ?? '')
  const rpe = mean((match?.slice(1) ?? []).filter(Boolean).map((text) => Number(text.replace(',', '.'))))
  return rpe !== undefined && rpe <= 10 ? rpe : undefined
}

function measure(date: string, entries: LogEntry[], plan: ProgramDay | undefined, minimum: number, sessionRpe: number | undefined): TrainedDay {
  const progress = dayProgress(entries, minimum)
  const done = progress.done === 1
  // One timed plank says nothing about how long the lifts around it took.
  const minutes = Math.max(progress.minutes ?? 0, done ? minimum : 0)
  const activity = dayActivity(plan, entries, true)
  const inFull = !!plan && !activity.replaced && programProgress(plan, entries).done
  const watched = entries.filter(({ watch }) => watch)
  // What was typed for each lift says how hard the gym session on the watch was.
  const typedRpe = sessionRpe ?? average(entries.filter(({ summary }) => summary)) ?? average(entries.filter(({ watch }) => !watch))

  const sessions = watched.map((entry) => {
    const type = typeOf(entry.watch!.kind)
    return { type, minutes: entry.watch!.seconds / 60, rpe: sessionRpe ?? rpeOf(entry) ?? (isApart(type) ? undefined : typedRpe) }
  })
  // What the watch did not see, or all of it. Less than a second is only rounding.
  const rest = minutes - sum(sessions.map((session) => session.minutes))
  if (rest > 1 / 60) sessions.push({ type: activity.main?.type ?? 'conditioning', minutes: rest, rpe: typedRpe })

  const types: TrainedDay['types'] = {}
  for (const session of sessions) types[session.type] = (types[session.type] ?? 0) + session.minutes
  return {
    date,
    minutes,
    done,
    // Lifts with no time at all were not a rest day, so the load is unknown.
    load: sessions.some(({ rpe }) => rpe === undefined) || (sessions.length === 0 && entries.some(isExercise)) ? undefined : sum(sessions.map((session) => session.minutes * session.rpe!)),
    efforts: sessions.flatMap(({ rpe, minutes }) => (rpe === undefined ? [] : { rpe, minutes })),
    types,
    ...(plan && { planned: plan.type }),
    asPlanned: inFull || (done && !activity.replaced),
    inFull,
  }
}

/** Every day from the first one planned or logged up to today, oldest first. */
export function trainedDays(entries: LogEntry[], schedule: ProgramDay[], today: string, minimum: number, efforts: ReadonlyMap<string, number> = new Map()): TrainedDay[] {
  const logged = byDate(entries)
  const plans = new Map(schedule.map((plan) => [plan.date, plan]))
  const first = [today, ...logged.keys(), ...plans.keys()].sort()[0]!
  const days: TrainedDay[] = []
  for (let date = first; date <= today; date = addDays(date, 1)) days.push(measure(date, logged.get(date) ?? [], plans.get(date), minimum, efforts.get(date)))
  return days
}

/** Days in a row with the minimum done. Today only counts once it is done, and does not end a streak before that. */
export function streaks(days: TrainedDay[]): { current: number; best: number } {
  let current = 0
  let best = 0
  days.forEach(({ done }, index) => {
    if (done) current++
    else if (index < days.length - 1) current = 0
    best = Math.max(best, current)
  })
  return { current, best }
}

export interface Period {
  from: string
  to: string
  days: TrainedDay[]
}

const weekday = (date: string) => (new Date(`${date}T12:00:00`).getDay() + 6) % 7

/** The Monday of its week. */
export const weekOf = (date: string) => addDays(date, -weekday(date))

/** Weeks start on Monday. The first and last can be shorter. */
export function toWeeks(days: TrainedDay[]): Period[] {
  const weeks: Period[] = []
  for (const day of days) {
    if (weeks.length === 0 || weekday(day.date) === 0) weeks.push({ from: day.date, to: day.date, days: [] })
    const week = weeks.at(-1)!
    week.days.push(day)
    week.to = day.date
  }
  return weeks
}

export const minutesIn = (days: TrainedDay[]) => sum(days.map(({ minutes }) => minutes))

export interface Load {
  date: string
  /** The last seven days together, at the average of those known. Undefined if too few are. */
  load: number | undefined
  /** What the four weeks before those say is usual. Missing until there are two weeks to go by. */
  usual?: { low: number; high: number }
}

/** Fewer known days out of seven say too little about the week. */
export const LEAST_KNOWN_DAYS = 5

const knownLoads = (days: TrainedDay[]) => days.flatMap(({ load }) => load ?? [])

/**
 * Seven days against what was usual before them, as on a Garmin watch. The seven days are left out
 * of the usual ones, because counting them twice hides a jump (Lolli 2019). A day whose effort is not
 * known is left out of the average, not guessed.
 */
export function loads(days: TrainedDay[]): Load[] {
  // Before there are seven days, it would only show them adding up.
  return days.slice(6).map(({ date }, position) => {
    const index = position + 6
    const recent = knownLoads(days.slice(index - 6, index + 1))
    const before = knownLoads(days.slice(Math.max(0, index - 34), index - 6))
    const week = (mean(before) ?? 0) * 7
    return { date, load: recent.length >= LEAST_KNOWN_DAYS ? mean(recent)! * 7 : undefined, ...(before.length >= 14 && week > 0 && { usual: { low: week * 0.8, high: week * 1.3 } }) }
  })
}

/** Minutes by kind, most first. */
/** The old name for weight training counts with it. */
const oneName = (type: TrainingType): TrainingType => (type === 'bodybuilding' ? 'powerlifting' : type)

export function minutesByType(days: TrainedDay[]): { type: TrainingType; minutes: number }[] {
  const totals = new Map<TrainingType, number>()
  for (const { types } of days) for (const [type, minutes] of Object.entries(types) as [TrainingType, number][]) totals.set(oneName(type), (totals.get(oneName(type)) ?? 0) + minutes)
  return [...totals].map(([type, minutes]) => ({ type, minutes })).sort((a, b) => b.minutes - a.minutes)
}

/** Minutes in three zones by RPE, as in Seiler's work on how endurance athletes train. */
export function minutesByEffort(days: TrainedDay[]): [easy: number, moderate: number, hard: number] {
  const zones: [number, number, number] = [0, 0, 0]
  for (const { rpe, minutes } of days.flatMap(({ efforts }) => efforts)) zones[rpe < 5 ? 0 : rpe < 7 ? 1 : 2] += minutes
  return zones
}

/** How many planned days of each kind were done, and in full. Today only counts once it is. */
export function planKept(days: TrainedDay[]): { type: TrainingType; planned: number; done: number; full: number }[] {
  const kinds = new Map<TrainingType, { planned: number; done: number; full: number }>()
  days.forEach(({ planned, asPlanned, inFull }, index) => {
    if (!planned || (index === days.length - 1 && !asPlanned)) return
    const kind = kinds.get(oneName(planned)) ?? { planned: 0, done: 0, full: 0 }
    kinds.set(oneName(planned), { planned: kind.planned + 1, done: kind.done + (asPlanned ? 1 : 0), full: kind.full + (inFull ? 1 : 0) })
  })
  return [...kinds].map(([type, kind]) => ({ type, ...kind })).sort((a, b) => b.planned - a.planned)
}

/** Average minutes on each day of the week, Monday first. */
export function byWeekday(days: TrainedDay[]): (number | undefined)[] {
  return Array.from({ length: 7 }, (_, index) => mean(days.filter(({ date }) => weekday(date) === index).map(({ minutes }) => minutes)))
}

/** The same weeks, for charts of something else. */
export function weeksFrom(from: string, today: string): { from: string; to: string }[] {
  const weeks: { from: string; to: string }[] = []
  for (let start = from; start <= today; ) {
    const sunday = addDays(start, 6 - weekday(start))
    weeks.push({ from: start, to: sunday < today ? sunday : today })
    start = addDays(sunday, 1)
  }
  return weeks
}

/** How far a day is from the first to the last, from 0 to 1. */
export function placeOf(date: string, first: string, last: string): number {
  const time = (day: string) => new Date(`${day}T12:00:00`).getTime()
  return last > first ? (time(date) - time(first)) / (time(last) - time(first)) : 0.5
}

/** How the newest known load compares with what is usual. */
export function loadStatus(list: Load[]): 'more' | 'less' | 'usual' | undefined {
  const { load = 0, usual } = list.filter(({ load }) => load !== undefined).at(-1) ?? {}
  if (!usual) return undefined
  return load > usual.high ? 'more' : load < usual.low ? 'less' : 'usual'
}

/** Today does not count against the user, as long as it can still be done. */
export const settled = (days: TrainedDay[], today: string) => days.filter(({ date, done }) => date < today || done)

export function minutesText(minutes: number): string {
  const total = Math.round(minutes)
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`
}
