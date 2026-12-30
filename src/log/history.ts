import { parseExercise, sameExercise, type Exercise } from './exercise'
import type { LogEntry } from './log'

/** The exercise in an entry. Entries from before the log had fields are read from their text. */
export function exerciseOf(entry: LogEntry): Exercise | undefined {
  if (entry.watch || entry.minimum) return undefined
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

/** Planned exercises with no entry yet that day. Each entry covers one. */
export function notDone(planned: Exercise[], logged: LogEntry[]): Exercise[] {
  const names = logged.flatMap((entry) => entry.planned ?? exerciseOf(entry)?.name ?? [])
  return planned.filter((plan) => {
    const found = names.findIndex((name) => sameExercise(name, plan.name))
    if (found === -1) return true
    names.splice(found, 1)
    return false
  })
}
