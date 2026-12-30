import { formatExercise, parseExercise, sameExercise, type Exercise } from './exercise'
import type { LogEntry } from './log'

/** The exercise in an entry. Entries from before the log had fields are read from their text. */
export function exerciseOf(entry: LogEntry): Exercise | undefined {
  if (entry.watch || entry.summary || entry.minimum) return undefined
  return entry.exercise ?? parseExercise(entry.raw_text)
}

/** The latest earlier day with this exercise, and everything done of it that day. */
export function lastTime(entries: LogEntry[], name: string, before: string): { date: string; exercises: Exercise[] } | undefined {
  if (name.trim() === '') return undefined
  const matches = entries.flatMap((entry) => {
    const exercise = entry.date < before ? exerciseOf(entry) : undefined
    return exercise && sameExercise(exercise.name, name) ? [{ date: entry.date, exercise }] : []
  })
  const date = matches.map((match) => match.date).sort().at(-1)
  if (!date) return undefined
  return { date, exercises: matches.filter((match) => match.date === date).map(({ exercise }) => exercise) }
}

/** Planned exercises with no entry yet that day. Each entry covers one: the one it was logged from, or one of that name. */
export function notDone(plans: Exercise[], logged: LogEntry[]): Exercise[] {
  const left = [...plans]
  const take = (matches: (plan: Exercise) => boolean) => {
    const index = left.findIndex(matches)
    if (index !== -1) left.splice(index, 1)
    return index !== -1
  }
  const others = logged.filter(({ planned }) => !planned || !take((plan) => formatExercise(plan) === planned))
  for (const entry of others) {
    const name = exerciseOf(entry)?.name
    if (name) take((plan) => sameExercise(plan.name, name))
  }
  return left
}
