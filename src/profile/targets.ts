import { exerciseKey, minutesOf } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { weightedName } from '../log/library'
import type { LogEntry } from '../log/log'
import { formatDate, type ProgramDay, type TrainingType } from '../program/program'
import { trainedDays } from '../progress/days'
import { kilos, repsIn } from '../progress/lifts'
import { FASTEST_PACE, LEAST_KM, runDaysIn, runsIn, type Run } from '../progress/runs'
import settings from '../settings.json'
import { formatDuration } from '../watch/workout'

/** What a goal asks for, chosen from lists, so the log can always tell whether it was reached. */
export type Target =
  | { kind: 'lift'; name: string; kg: number }
  | { kind: 'run'; km: number; seconds?: number }
  | { kind: 'reps'; name: string; reps: number }
  | { kind: 'hold'; name: string; seconds: number }
  | { kind: 'streak'; days: number }

/** The kinds of training that can have a goal, and what each is about. */
export const SUBJECTS = { strength: 'Strength', running: 'Running', calisthenics: 'Calisthenics', training: 'Training' } as const
export type Subject = keyof typeof SUBJECTS

/** For its colour and pattern. */
export const LOOKS: Record<Target['kind'], TrainingType> = { lift: 'powerlifting', run: 'running', reps: 'calisthenics', hold: 'calisthenics', streak: 'powerlifting' }

export const HALF_MARATHON = 21.0975
export const MARATHON = 42.195

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

export function isTarget(value: unknown): value is Target {
  const { kind, name, kg, km, seconds, reps, days } = (value ?? {}) as Record<string, unknown>
  const isNamed = typeof name === 'string' && name !== ''
  if (kind === 'lift') return isNamed && isCount(kg)
  if (kind === 'run') return isCount(km) && km >= LEAST_KM && (seconds === undefined || (isCount(seconds) && seconds >= km * FASTEST_PACE))
  if (kind === 'reps') return isNamed && isCount(reps)
  if (kind === 'hold') return isNamed && isCount(seconds)
  return kind === 'streak' && isCount(days)
}

const tidyNumber = (value: number) => String(Math.round(value * 10) / 10)
const kmText = (km: number) => (km === HALF_MARATHON ? 'Half marathon' : km === MARATHON ? 'Marathon' : `${Math.round(km * 100) / 100} km`)

export function titleOf(target: Target): string {
  switch (target.kind) {
    case 'lift':
      return `${target.name} ${target.kg} kg`
    case 'run':
      return target.seconds ? `${kmText(target.km)} in ${formatDuration(target.seconds)}` : `Run ${kmText(target.km).replace(/^[HM]/, (letter) => `a ${letter.toLowerCase()}`)}`
    case 'reps':
      return `${target.name} × ${target.reps}`
    case 'hold':
      return `${target.name} for ${formatDuration(target.seconds)}`
    case 'streak':
      return `${target.days} days in a row`
  }
}

/** What will tick it off. */
export function describeTarget(target: Target): string {
  switch (target.kind) {
    case 'lift':
      return `any set of ${target.name} at ${target.kg} kg or more`
    case 'run':
      return target.seconds ? 'a run that far or further, at that pace or faster' : 'a run that far or further'
    case 'reps':
      return `${target.reps} ${target.reps === 1 ? 'rep' : 'reps'} or more in one set`
    case 'hold':
      return 'one hold that long or longer'
    case 'streak':
      return `${target.days} days in a row with the minimum done`
  }
}

/** Always to choose from. */
const LIFTS = ['Squat', 'Bench press', 'Deadlift', 'Overhead press']
const BODYWEIGHT = ['Pull-ups', 'Push-ups', 'Dips', 'Plank']

/** The exercises for a goal: the usual ones, and those in the log and the program. Pull-ups can be both. */
export function exerciseChoices(entries: LogEntry[], schedule: ProgramDay[]): { lifts: string[]; bodyweight: string[] } {
  const all = [...entries.flatMap((entry) => exerciseOf(entry) ?? []), ...schedule.flatMap(({ exercises }) => exercises)]
  /** The first way of writing each. */
  const unique = (names: string[]) => names.filter((name, index) => name && names.findIndex((other) => exerciseKey(other) === exerciseKey(name)) === index).sort((a, b) => a.localeCompare(b))
  const names = (list: typeof all) => [...new Set(list.map(({ name }) => name))]
  const usual = new Set(LIFTS.map(exerciseKey))
  return {
    lifts: unique([...LIFTS, ...names(all.filter(({ weight }) => kilos(weight)))]),
    bodyweight: unique([...BODYWEIGHT, ...names(all.filter(({ name, weight, distance, calories, reps, time }) => !kilos(weight) && !distance && !calories && (reps || time) && !usual.has(exerciseKey(name))))]),
  }
}

export interface CheckData {
  entries: LogEntry[]
  schedule: ProgramDay[]
  today: string
}

export interface Progress {
  /** The first day it was reached, from `since` on. */
  reachedOn?: string
  /** "Best so far: 190 kg, Mon 28 Dec". */
  text?: string
  /** It was done before the goal was set, which does not count. */
  before?: string
  /** From 0 to 1. */
  part?: number
}

/** This goes down as well as up. */
const isNow = ({ kind }: Target) => kind === 'streak'

/** "8", "8, 7, 6", "5–8" or "10/10". */
const PLAIN_REPS = /^\s*\d+(?:\s*[,/–-]\s*\d+)*\s*(?:reps?)?\s*(?:(?:each|per|a) side|each)?\s*$/i

/** What was done on a day, how that reads, and how close it is. 1 or more is there. */
interface Try {
  date: string
  text: string
  part: number
}

/** Goes through the log once for any number of targets. */
export function checker({ entries: all, schedule, today }: CheckData): (target: Target, since?: string) => Progress {
  // A wrong clock can leave entries from the future.
  const entries = all.filter(({ date }) => date <= today)
  const runDays = runDaysIn(schedule)
  const exercises = entries.flatMap((entry) => {
    const exercise = exerciseOf(entry)
    return exercise ? [{ date: entry.date, key: exerciseKey(exercise.name), exercise }] : []
  })
  // A pull-up with a weight is logged as a weighted one, and counts for a goal of pull-ups.
  const named = (name: string) => {
    const keys = [exerciseKey(name), exerciseKey(weightedName(name))]
    return exercises.filter(({ key }) => keys.includes(key))
  }
  let days: { date: string; done: boolean }[] | undefined

  const tries = (target: Target): Try[] => {
    switch (target.kind) {
      case 'run': {
        // A watch rarely stops at exactly 5.00.
        const isFar = ({ km }: Run) => km >= target.km * 0.99
        if (!target.seconds) return runsIn(entries, runDays, true).map((run) => ({ date: run.date, text: `${run.km.toFixed(1)} km`, part: isFar(run) ? 1 : Math.min(run.km / target.km, 0.99) }))
        return runsIn(entries, runDays).filter(isFar).map(({ date, pace }) => {
          const seconds = pace * target.km
          return { date, text: formatDuration(seconds), part: Math.round(seconds) <= target.seconds! ? 1 : Math.min(target.seconds! / seconds, 0.99) }
        })
      }
      case 'lift':
        return named(target.name).flatMap(({ date, exercise }) => {
          const kg = kilos(exercise.weight)
          // Not a try that failed.
          return kg && repsIn(exercise.reps)?.reps !== 0 ? [{ date, text: `${tidyNumber(kg)} kg`, part: kg / target.kg }] : []
        })
      case 'reps':
        return named(target.name).flatMap(({ date, exercise }) => {
          // "20 in 60 sec" has another number in it.
          const reps = PLAIN_REPS.test(exercise.reps ?? '') ? repsIn(exercise.reps)?.reps : undefined
          return reps ? [{ date, text: `${reps} ${reps === 1 ? 'rep' : 'reps'}`, part: reps / target.reps }] : []
        })
      case 'hold':
        return named(target.name).flatMap(({ date, exercise }) => {
          // The log has the total time of all sets.
          const seconds = Math.round(((minutesOf(exercise.time) ?? 0) * 60) / Math.max(1, Number(/\d+/.exec(exercise.sets ?? '')?.[0] ?? 1)))
          return seconds ? [{ date, text: formatDuration(seconds), part: seconds / target.seconds }] : []
        })
      case 'streak': {
        days ??= trainedDays(entries, schedule, today, settings.minimumMinutes)
        let count = 0
        // Today does not end a streak before it is over.
        return days.filter(({ date, done }) => done || date < today).map(({ date, done }) => {
          count = done ? count + 1 : 0
          return { date, text: `${count} ${count === 1 ? 'day' : 'days'}`, part: count / target.days }
        })
      }
    }
  }

  return (target, since = '') => {
    const list = tries(target).sort((a, b) => a.date.localeCompare(b.date))
    const reached = list.find(({ date, part }) => part >= 1 && date >= since)
    const top = (tries: Try[]) => tries.reduce<Try | undefined>((best, item) => (best && best.part >= item.part ? best : item), undefined)
    const before = list.find(({ date, part }) => part >= 1 && date < since)
    // Someone who did it before starts again.
    const best = isNow(target) ? list.at(-1) : top(before ? list.filter(({ date }) => date >= since) : list)
    return {
      ...(reached && { reachedOn: reached.date }),
      // With nothing to show yet, the bar is there and empty.
      part: Math.min(best?.part ?? 0, 1),
      ...(best && best.part > 0 && { text: isNow(target) ? `Now: ${best.text}` : `Best so far: ${best.text}, ${formatDate(best.date, today)}` }),
      ...(before && { before: `${before.text}, ${formatDate(before.date, today)}` }),
    }
  }
}
