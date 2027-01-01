import { formatExercise } from './exercise'
import { exerciseOf } from './history'
import { bodyIn, curatedName, libraryName } from './library'
import { isExercise, type LogEntry } from './log'
import { onMachine, storedOn } from './units'

/** An entry from before the log had fields, if there is no doubt about what it was: a name of the list and its numbers, and no other words. */
function readText(entry: LogEntry) {
  const exercise = exerciseOf(entry)
  if (!exercise || exercise.notes || !curatedName(exercise.name)) return undefined
  // "Row 3×10 60kg" was done with a bar.
  return onMachine(curatedName(exercise.name)!) && (exercise.reps || exercise.weight) ? undefined : exercise
}

/**
 * The entries whose exercise is written another way than it is kept now, as they should read.
 * The wording from before stays on each.
 */
export const renamed = (entries: LogEntry[]): LogEntry[] =>
  entries.flatMap((entry) => {
    if (!isExercise(entry)) return []
    const exercise = entry.exercise ?? readText(entry)
    if (!exercise) return []
    const next = storedOn(entry.date, exercise)
    if (!next.name || (entry.exercise && next.name === exercise.name && next.distance === exercise.distance && next.weight === exercise.weight)) return []
    return [{ ...entry, exercise: next, raw_text: formatExercise(next), ...(!entry.exercise && { fromWords: true as const }), original_text: entry.original_text ?? entry.raw_text }]
  })

/** Those that only the owner can say the exercise of: not in the list, or with more words than a name and numbers. The latest first. */
export const unclear = (entries: LogEntry[]): { date: string; text: string }[] =>
  entries
    .filter((entry) => isExercise(entry) && (entry.exercise ? !libraryName(entry.exercise.name) || bodyIn(entry.date, entry.exercise.name, entry.exercise.weight) === 'ask' : !readText(entry)))
    .map(({ date, raw_text }) => ({ date, text: raw_text }))
    .sort((a, b) => b.date.localeCompare(a.date))
