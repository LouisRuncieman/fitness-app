import { weightedName } from './library'
import type { ProgramDay } from '../program/program'
import { doneByWatch } from '../watch/plannedWork'
import { asStored } from './units'
import { exerciseKey, formatExercise, LOAD_FIELDS, parseExercise, plannedExercise, sameExercise, type Exercise } from './exercise'
import { isExercise, type LogEntry } from './log'

/** The exercise in an entry. Entries from before the log had fields are read from their text. */
export function exerciseOf(entry: LogEntry): Exercise | undefined {
  return isExercise(entry) ? (entry.exercise ?? parseExercise(entry.raw_text)) : undefined
}

export interface LastTime {
  date: string
  exercises: Exercise[]
}

/**
 * Finds the latest earlier day with an exercise, and everything done of it that day. Goes through the
 * log only once, because it is asked again for every exercise and with every letter typed.
 */
export function lastTimes(entries: LogEntry[]): (name: string, before: string) => LastTime | undefined {
  const done = new Map<string, { date: string; exercise: Exercise }[]>()
  for (const entry of entries) {
    const exercise = exerciseOf(entry)
    if (!exercise) continue
    const key = exerciseKey(exercise.name)
    const list = done.get(key)
    if (list) list.push({ date: entry.date, exercise })
    else done.set(key, [{ date: entry.date, exercise }])
  }
  return (name, before) => {
    if (name.trim() === '') return undefined
    const matches = (done.get(exerciseKey(name)) ?? []).filter(({ date }) => date < before)
    const date = matches.map((match) => match.date).sort().at(-1)
    if (!date) return undefined
    return { date, exercises: matches.filter((match) => match.date === date).map(({ exercise }) => exercise) }
  }
}

/** The names logged on the most days since `from`, most first, as they were last written. */
export function mostLogged(entries: LogEntry[], from: string): string[] {
  const found = new Map<string, { name: string; days: Set<string> }>()
  for (const entry of entries) {
    const name = entry.date >= from && exerciseOf(entry)?.name.trim()
    if (!name) continue
    const days = found.get(exerciseKey(name))?.days ?? new Set()
    found.set(exerciseKey(name), { name, days: days.add(entry.date) })
  }
  return [...found.values()].sort((a, b) => b.days.size - a.days.size).map(({ name }) => name)
}

/** An exercise that was just chosen, with the numbers of last time to start from. */
export function likeLastTime(name: string, last: (name: string) => LastTime | undefined): Exercise {
  const typed = asStored({ name })
  const before = typed.distance ? undefined : last(typed.name)?.exercises[0]
  return { ...Object.fromEntries(LOAD_FIELDS.flatMap((key) => (before?.[key] ? [[key, before[key]]] : []))), ...typed }
}

/** Planned exercises with no entry yet that day. Each entry covers one: the one it was logged from, or one of that name. */
export function notDone<Plan extends Exercise>(plans: Plan[], logged: LogEntry[]): Plan[] {
  const left = [...plans]
  const take = (matches: (plan: Exercise) => boolean) => {
    const index = left.findIndex(matches)
    if (index !== -1) left.splice(index, 1)
    return index !== -1
  }
  const others = logged.filter(({ planned, extra }) => !extra && (!planned || !take((plan) => isSame(plan, planned))))
  for (const entry of others) {
    const name = exerciseOf(entry)?.name
    // Done with a weight, it is the planned one and more.
    if (name && !take((plan) => sameExercise(plan.name, name))) take((plan) => sameExercise(weightedName(plan.name), name))
  }
  return left
}

/** Whether a line that was saved is this plan. It may have been saved before the name was written as now. */
export const isSame = (plan: Exercise, text: string) => formatExercise(plan) === text || formatExercise(plan) === formatExercise(plannedExercise(text))

/**
 * What is not logged yet, apart from what will not be done. A skipped exercise is not a done one, so it
 * only matters here and never to the progress. One that was logged after all no longer counts as skipped.
 */
export function stillToDo<Plan extends Exercise>(plans: Plan[], logged: LogEntry[], skipped: readonly string[]): { todo: Plan[]; skipped: Plan[] } {
  const todo = notDone(plans, logged)
  const out = skipped.flatMap((text) => {
    const index = todo.findIndex((plan) => isSame(plan, text))
    return index === -1 ? [] : todo.splice(index, 1)
  })
  return { todo, skipped: out }
}

interface ProgramProgress {
  /** Every planned exercise is logged, or the session was ticked off. */
  done: boolean
  ticked: boolean
  /** Planned exercises, and how many of them are logged. */
  total: number
  logged: number
}

/** How much of the planned session was done. Without exercises in the plan, only the watch or the tick can tell. */
export function programProgress(plan: ProgramDay | undefined, logged: LogEntry[]): ProgramProgress {
  const plans = plan?.exercises ?? []
  const ticked = logged.some(({ program }) => program)
  const left = notDone(plans, logged).length
  return { done: ticked || (plans.length > 0 && left === 0) || doneByWatch(plan, logged), ticked, total: plans.length, logged: plans.length - left }
}
