import { formatExercise } from './exercise'
import { exerciseOf } from './history'
import { asShipped, curatedName, isListed, libraryName, matchKey } from './library'
import { isExercise, type LogEntry } from './log'
import { asStored, onMachine } from './units'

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
export const renamed = (entries: LogEntry[]): LogEntry[] => asShipped(() => rewritten(entries))

const rewritten = (entries: LogEntry[]): LogEntry[] =>
  entries.flatMap((entry) => {
    if (!isExercise(entry)) return []
    const exercise = entry.exercise ?? readText(entry)
    if (!exercise) return []
    const next = asStored(exercise)
    if (!next.name || (entry.exercise && next.name === exercise.name && next.distance === exercise.distance)) return []
    // "Strict Press" may since have become an exercise of its own, which this app does not ship yet.
    if (matchKey(next.name) !== matchKey(exercise.name) && isListed(exercise.name)) return []
    return [{ ...entry, exercise: next, raw_text: formatExercise(next), ...(!entry.exercise && { fromWords: true as const }), original_text: entry.original_text ?? entry.raw_text }]
  })

/** Those that only the owner can say the exercise of: not in the list, or with more words than a name and numbers. The latest first. */
export const unclear = (entries: LogEntry[]): { date: string; text: string }[] =>
  entries
    .filter((entry) => isExercise(entry) && (entry.exercise ? !libraryName(entry.exercise.name) : !readText(entry)))
    .map(({ date, raw_text }) => ({ date, text: raw_text }))
    .sort((a, b) => b.date.localeCompare(a.date))
