import { timesMoved } from '../log/counting'
import { exerciseKey } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { libraryState } from '../log/library'
import type { LogEntry } from '../log/log'
import { rpeOf } from './days'

/** One logged line of sets with a weight. */
interface Lift {
  date: string
  key: string
  name: string
  weight: number
  /** In the best set. */
  reps: number
  sets: number
  /** All kilos moved, counting both dumbbells and both sides. */
  volume: number
  /** Estimated one-rep max. Missing for sets too long to say. */
  max?: number
}

const numbersIn = (text = '') => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((number) => Number(number.replace(',', '.')))

/** "92,5" or "92.5kg", or the lower end of a range. Pounds, "2×20" and "bodyweight + 10" say something else. */
export function kilos(text = ''): number | undefined {
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:[–-]\s*\d+(?:[.,]\d+)?\s*)?(?:kgs?)?$/i.exec(text.trim())
  return match ? Number(match[1]!.replace(',', '.')) : undefined
}

/** Over this, the formula is no longer close. */
const MOST_REPS = 12

/** Epley's formula. The RPE says how many reps were left, which count as done. */
export function estimateMax(weight: number, reps: number, rpe?: number): number | undefined {
  // Below 5, nobody can tell how many were left.
  const all = reps + (rpe !== undefined && rpe >= 5 ? 10 - rpe : 0)
  if (reps < 1 || all > MOST_REPS) return undefined
  return all <= 1 ? weight : weight * (1 + all / 30)
}

/** The reps of the best set, and of each one if they are listed. "10/10" is ten on each side. */
export function repsIn(text?: string): { reps: number; listed: number[] } | undefined {
  // Always whole, so the commas in "5,5,5" stand between sets.
  const listed = (text?.replace(/(\d+)\s*\/\s*\d+/g, '$1').match(/\d+/g) ?? []).map(Number)
  if (listed.length === 0) return undefined
  // "5–8" is at least 5. "5, 5, 4" is three sets.
  return /\d\s*[–-]\s*\d/.test(text!) ? { reps: Math.min(...listed), listed: [] } : { reps: Math.max(...listed), listed: listed.length > 1 ? listed : [] }
}

/** Moves that lift the body itself, so a weight with them is what was added to it. */
export const isOwnWeight = (name: string) => /\b(pull-?ups?|chin-?ups?|dips?)\b/i.test(name) && !/\b(assisted|machine|band)/i.test(name)

/**
 * With a `bodyweight`, it counts towards the volume of pull-ups and dips, also of those without added
 * weight. Without one they are as typed, which is what bests and estimates go by.
 */
export function liftsIn(entries: LogEntry[], bodyweight = 0): Lift[] {
  const state = libraryState()
  // After a change to the log, nearly all of it was read before, and an entry is never changed, only replaced.
  return entries.flatMap((entry) => {
    const known = read.get(entry)
    if (known && known.state === state && known.bodyweight === bodyweight) return known.lifts
    const lifts = liftOf(entry, bodyweight)
    read.set(entry, { state, bodyweight, lifts })
    return lifts
  })
}

const read = new WeakMap<LogEntry, { state: object; bodyweight: number; lifts: Lift[] }>()

function liftOf(entry: LogEntry, bodyweight: number): Lift[] {
  const exercise = exerciseOf(entry)
  const own = exercise && bodyweight > 0 && isOwnWeight(exercise.name) ? bodyweight : 0
  // "+10", "bw + 10kg" and "bodyweight" all say what was added.
  const weight = own ? (kilos(exercise!.weight?.replace(/^(?:bodyweight|bw)?\s*\+?\s*/i, '')) ?? (/^(bodyweight|bw)?$/i.test(exercise!.weight?.trim() ?? '') ? 0 : undefined)) : kilos(exercise?.weight)
  const found = repsIn(exercise?.reps)
  if (!exercise || weight === undefined || (!weight && !own) || !found) return []
  const { reps, listed } = found
  const isList = listed.length > 0
  const sets = isList ? listed.length : (numbersIn(exercise.sets)[0] ?? 1)
  const volume = (weight + own) * timesMoved(exercise.name) * (isList ? listed.reduce((total, count) => total + count, 0) : sets * reps)
  const max = weight ? estimateMax(weight, reps, rpeOf(entry)) : undefined
  return [{ date: entry.date, key: exerciseKey(exercise.name), name: exercise.name, weight, reps, sets, volume, ...(max && { max }) }]
}

/** The best estimate of each day, oldest first. */
export function maxByDay(lifts: Lift[]): Lift[] {
  const best = new Map<string, Lift>()
  for (const lift of lifts) if (lift.max && lift.max > (best.get(lift.date)?.max ?? 0)) best.set(lift.date, lift)
  return [...best.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** Each exercise once, the most trained first, named as it was last written. */
export function liftNames(lifts: Lift[]): { key: string; name: string }[] {
  const days = new Map<string, { name: string; dates: Set<string> }>()
  for (const { key, name, date } of [...lifts].sort((a, b) => a.date.localeCompare(b.date))) {
    days.set(key, { name, dates: (days.get(key)?.dates ?? new Set()).add(date) })
  }
  return [...days].sort(([, a], [, b]) => b.dates.size - a.dates.size).map(([key, { name }]) => ({ key, name }))
}
