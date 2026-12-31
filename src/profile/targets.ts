import { exerciseKey, minutesOf } from '../log/exercise'
import { exerciseOf } from '../log/history'
import type { LogContents, LogEntry } from '../log/log'
import { parseSpoken } from '../log/speech'
import { formatShortDate, type ProgramDay, type TrainingType } from '../program/program'
import { trainedDays, weekOf } from '../progress/days'
import { kilos, liftsIn, repsIn } from '../progress/lifts'
import { kmIn, runDaysIn, runsIn, type Run } from '../progress/runs'
import settings from '../settings.json'
import { formatDuration } from '../watch/workout'

/** What the title of a goal asks for, in a form that the log can answer. */
export type Target =
  | { kind: 'run'; km: number; seconds?: number }
  | { kind: 'running'; km: number; period: 'week' | 'month' | 'year' }
  | { kind: 'lift'; name: string; kg: number; reps: number; sets: number }
  | { kind: 'reps'; name: string; reps: number }
  | { kind: 'hold'; name: string; minutes: number }
  | { kind: 'distance'; name: string; km: number; minutes?: number }
  | { kind: 'streak'; days: number }
  | { kind: 'vo2'; value: number }

/** The kind of training it belongs to, for its colour and pattern. */
export const typeOfTarget = ({ kind }: Target): TrainingType =>
  ({ run: 'running', running: 'running', vo2: 'running', lift: 'powerlifting', streak: 'powerlifting', reps: 'calisthenics', hold: 'calisthenics', distance: 'conditioning' } as const)[kind]

const NAMES: Record<string, string> = { bench: 'Bench press', ohp: 'Overhead press', press: 'Overhead press', dead: 'Deadlift' }
/** Not something in the log, whatever numbers follow. */
const NOT_LOGGED = /\b(?:lose|gain|weigh|body ?weight|body ?fat|fat|waist|total|calories|steps|sleep|percent)\b|%/i
const OTHER_SPORTS = /\b(?:row(?:ing|er)?|erg|bike|biking|cycl\w*|ride|swim\w*|ski\w*|walk\w*|hik\w*|ruck\w*|carr\w*|sled|lunges?|crawl)\b/i
/** Faster than this for each kilometre, a time without a unit must be in hours. */
const FASTEST_SECONDS = 150

/** Undefined if there is no telling, so the user ticks it off. A wrong tick would be worse than none. */
export function parseTarget(title: string, names: string[] = []): Target | undefined {
  const text = title
    .trim()
    .toLowerCase()
    .replace(/[’']/g, '')
    // When, not what.
    .replace(/\b(?:with)?in \d+ (?:days|weeks|months|years)\b/g, ' ')
    .replace(/\b(?:by|before|until) (?!\d+ ?(?:kg|reps)).*$/, ' ')
    .replace(/\bin (?:20\d\d|january|february|march|april|may|june|july|august|september|october|november|december)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (NOT_LOGGED.test(text)) return undefined
  const vo2 = /\bvo2 ?(?:max)?\D*(\d\d(?:\.\d)?)\b/.exec(text)
  if (vo2) return { kind: 'vo2', value: Number(vo2[1]) }
  const streak = /\b(\d+)[ -]days?(?: (?:in a row|streak|straight|running)|-streak)\b|\bstreak of (\d+)\b/.exec(text)
  if (streak) return { kind: 'streak', days: Number(streak[1] ?? streak[2]) }
  const run = runTarget(text)
  if (run !== undefined) return run ?? undefined
  // How often is not checked.
  if (/\b(?:every|daily|(?:a|per|each) (?:day|week|month|year))\b|\/ ?(?:day|week|month)/.test(text)) return undefined
  return exerciseTarget(text, names)
}

/** Null if it is about running, but cannot be checked. Undefined if it is about something else. */
function runTarget(text: string): Target | null | undefined {
  const far = /\b(\d+(?:[.,]\d+)?) ?(km|k|kilomet\w+|miles?)\b/.exec(text)
  const isRunning = /\b(?:run\w*|jog\w*|parkrun|marathon)\b/.test(text)
  if (OTHER_SPORTS.test(text) || (!far && !isRunning)) return undefined
  // "Bench press 100 k" is no distance, and "5k" alone is a run.
  const named = text.replace(far?.[0] ?? '', '').replace(/\b(?:run\w*|jog\w*|parkrun|my|a|an|the|first|sub|under|below|in|less|than|faster|min\w*|sec\w*|hours?|h|pb|race|finish|complete|do|get|hit|break|without|stopping|half|marathon|time|for|of|week|month|year|per|this|each|and|to|total)\b|[^a-z]/g, '')
  if (!isRunning && named) return undefined
  if (/\/ ?km|\bper (?:km|mile)|\bpace\b|\bto \d/.test(text)) return null
  const marathon = /\bhalf[ -]?marathon\b/.test(text) ? 21.0975 : /\bmarathon\b/.test(text) ? 42.195 : undefined
  const km = marathon ?? (far ? Number(far[1]!.replace(',', '.')) * (far[2]!.startsWith('mile') ? 1.609344 : 1) : 0)
  if (!km) return null
  const period = /(?:\b(?:a|per|in one|each|every|this)|\/) ?(week|month|year)\b/.exec(text)?.[1] as 'week' | 'month' | 'year' | undefined
  // "Run 10 km this year" is one run.
  if (period && (period !== 'year' || km > 50)) return { kind: 'running', km, period }
  if (km > 100) return null

  const rest = far ? text.replace(far[0], ' ') : text
  const clock = /\b\d+(?::\d\d){1,2}\b/.exec(rest)?.[0]
  const spoken = /\b(\d+(?:\.\d+)?) ?(h(?:ours?|rs?)?|m(?:in(?:ute)?s?)?)\b(?: ?(?:and )?(\d+)(?: ?m(?:in(?:ute)?s?)?)?\b)?/.exec(rest)
  const bare = /\b(?:sub|under|below|in|less than|faster than)[ -]?(\d+(?:\.\d+)?)\b/.exec(rest)
  let minutes = 0
  if (clock) minutes = minutesOf(clock)!
  else if (spoken) minutes = spoken[2]!.startsWith('h') ? Number(spoken[1]) * 60 + Number(spoken[3] ?? 0) : Number(spoken[1])
  else if (bare) minutes = Number(bare[1])
  else return /\d/.test(rest) ? null : { kind: 'run', km }
  if (minutes * 60 < km * FASTEST_SECONDS && !spoken) minutes *= 60
  const seconds = Math.round(minutes * 60)
  return seconds / km < FASTEST_SECONDS || seconds / km > 1200 ? null : { kind: 'run', km, seconds }
}

function exerciseTarget(text: string, names: string[]): Target | undefined {
  const isFirst = /\bfirst\b/.test(text)
  const words = text
    .replace(/^(?:(?:i|want|to|be|able|can|get|hit|reach|do|achieve|manage|a|an|my|first|single|one) )+/, '')
    .replace(/\b(?:unbroken|in a row|in one go|in one set|nonstop|non-stop|1 ?rm|one rep max|max)\b/g, ' ')
    .replace(/\b(?:under|sub|below|less than|within)\b/g, ' in ')
    .replace(/(\d) ?(?:kgs?|kilos?) ?(?:for|x|×) ?(\d+)(?: reps?)?$/, '$1 kg $2 reps')
    .replace(/\s+/g, ' ')
    .trim()
  const found = parseSpoken(words, names)
  if (found.length !== 1) return isFirst && !/\d/.test(text) ? { kind: 'reps', name: words, reps: 1 } : undefined
  const { name: said, notes = '', reps, sets, weight, time, distance, rpe } = found[0]!.exercise
  // A number that was not understood may be the one that matters.
  if (/\d/.test(said + notes) || rpe) return undefined
  const name = names.find((known) => exerciseKey(known) === exerciseKey(said)) ?? NAMES[said.toLowerCase()] ?? said
  const whole = (value?: string) => (value && /^\d+$/.test(value) ? Number(value) : undefined)
  if ((reps && !whole(reps)) || (sets && !whole(sets))) return undefined
  if (weight) {
    const kg = kilos(weight)
    return kg && !time && !distance ? { kind: 'lift', name, kg, reps: whole(reps) ?? 1, sets: whole(sets) ?? 1 } : undefined
  }
  if (sets) return undefined
  const minutes = minutesOf(time)
  if (distance) {
    const km = kmIn(distance)
    // "Couch to 5k" is no exercise.
    const isKnown = OTHER_SPORTS.test(name) || names.includes(name)
    return km && !reps && isKnown ? { kind: 'distance', name, km, ...(minutes && { minutes }) } : undefined
  }
  if (minutes) return reps ? undefined : { kind: 'hold', name, minutes }
  if (whole(reps)) return { kind: 'reps', name, reps: whole(reps)! }
  return isFirst ? { kind: 'reps', name, reps: 1 } : undefined
}

const tidyNumber = (value: number) => String(Math.round(value * 10) / 10)
const kmText = (km: number) => (km === 21.0975 ? 'a half marathon' : km === 42.195 ? 'a marathon' : `${tidyNumber(km)} km`)
const minutesText = (minutes: number) => (Number.isInteger(minutes) ? `${minutes} min` : formatDuration(minutes * 60))

/** What will tick it off, for the user to check. */
export function describeTarget(target: Target): string {
  switch (target.kind) {
    case 'run':
      return `a run of ${kmText(target.km)}${target.seconds ? ` in ${formatDuration(target.seconds)} or less` : ' or more'}`
    case 'running':
      return `${tidyNumber(target.km)} km of running in one ${target.period}`
    case 'lift':
      return `${target.name} at ${target.kg} kg or more${target.sets > 1 ? `, ${target.sets}×${target.reps}` : target.reps > 1 ? ` for ${target.reps} reps` : ''}`
    case 'reps':
      return `${target.name}, ${target.reps} ${target.reps === 1 ? 'rep' : 'reps in one set'}`
    case 'hold':
      return `${target.name} for ${minutesText(target.minutes)}`
    case 'distance':
      return `${target.name}, ${tidyNumber(target.km)} km${target.minutes ? ` in ${minutesText(target.minutes)} or less` : ' or more'}`
    case 'streak':
      return `${target.days} days in a row with the minimum done`
    case 'vo2':
      return `a VO2 max of ${target.value} from Garmin`
  }
}

export interface CheckData {
  entries: LogEntry[]
  body?: LogContents['body']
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

/** These go down as well as up. */
const isNow = ({ kind }: Target) => kind === 'streak' || kind === 'vo2'

/** What was done on a day, how that reads, and how close it is. 1 or more is there. */
interface Try {
  date: string
  text: string
  part: number
}

/** Goes through the log once for any number of targets. */
export function checker({ entries: all, body, schedule, today }: CheckData): (target: Target, since?: string) => Progress {
  // A wrong clock can leave entries from the future.
  const entries = all.filter(({ date }) => date <= today)
  const lifts = liftsIn(entries)
  const runs = runsIn(entries, runDaysIn(schedule))
  const exercises = entries.flatMap((entry) => {
    const exercise = exerciseOf(entry)
    return exercise ? [{ date: entry.date, key: exerciseKey(exercise.name), exercise }] : []
  })
  const named = (name: string) => exercises.filter(({ key }) => key === exerciseKey(name))
  let days: { date: string; done: boolean }[] | undefined

  const tries = (target: Target): Try[] => {
    switch (target.kind) {
      case 'run': {
        // A watch rarely stops at exactly 5.00.
        const isFar = ({ km }: Run) => km >= target.km * 0.99
        if (!target.seconds) return runs.map((run) => ({ date: run.date, text: `${run.km.toFixed(1)} km`, part: isFar(run) ? 1 : Math.min(run.km / target.km, 0.99) }))
        return runs.filter(isFar).map(({ date, pace }) => {
          const seconds = pace * target.km
          return { date, text: formatDuration(seconds), part: Math.round(seconds) <= target.seconds! ? 1 : Math.min(target.seconds! / seconds, 0.99) }
        })
      }
      case 'running': {
        const sums = new Map<string, number>()
        return runs.map(({ date, km }) => {
          const period = target.period === 'week' ? weekOf(date) : date.slice(0, target.period === 'month' ? 7 : 4)
          const sum = (sums.get(period) ?? 0) + km
          sums.set(period, sum)
          return { date, text: `${tidyNumber(sum)} km`, part: sum / target.km }
        })
      }
      case 'lift':
        return lifts.filter((lift) => lift.key === exerciseKey(target.name) && lift.reps >= target.reps && lift.sets >= target.sets).map(({ date, weight }) => ({ date, text: `${tidyNumber(weight)} kg`, part: weight / target.kg }))
      case 'reps':
        return named(target.name).flatMap(({ date, exercise }) => {
          const reps = repsIn(exercise.reps)?.reps
          return reps ? [{ date, text: `${reps} ${reps === 1 ? 'rep' : 'reps'}`, part: reps / target.reps }] : []
        })
      case 'hold':
        return named(target.name).flatMap(({ date, exercise }) => {
          const minutes = minutesOf(exercise.time)
          return minutes ? [{ date, text: minutesText(minutes), part: minutes / target.minutes }] : []
        })
      case 'distance':
        return named(target.name).flatMap(({ date, exercise }) => {
          const km = kmIn(exercise.distance)
          const minutes = minutesOf(exercise.time)
          if (!km) return []
          if (!target.minutes) return [{ date, text: `${tidyNumber(km)} km`, part: km / target.km }]
          // Intervals have a time for each one.
          if (km < target.km || !minutes || exercise.sets || exercise.reps) return []
          const own = (minutes / km) * target.km
          return [{ date, text: formatDuration(own * 60), part: target.minutes / own }]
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
      case 'vo2':
        return [...(body ?? [])].flatMap(([date, { vo2Max }]) => (vo2Max && date <= today ? [{ date, text: tidyNumber(vo2Max), part: vo2Max / target.value }] : []))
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
      ...(best && best.part > 0 && { text: isNow(target) ? `Now: ${best.text}` : `Best so far: ${best.text}, ${formatShortDate(best.date)}`, part: Math.min(best.part, 1) }),
      ...(before && { before: `${before.text}, ${formatShortDate(before.date)}` }),
    }
  }
}
