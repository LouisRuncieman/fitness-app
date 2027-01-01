import { formatExercise } from './exercise'
import { isExercise, type LogEntry } from './log'
import { asStored } from './units'

/**
 * The entries whose exercise is written another way than it is kept now, as they should read.
 * The wording from before stays on each.
 */
export const renamed = (entries: LogEntry[]): LogEntry[] =>
  entries.flatMap((entry) => {
    const { exercise } = entry
    if (!exercise || !isExercise(entry)) return []
    const next = asStored(exercise)
    if (!next.name || (next.name === exercise.name && next.distance === exercise.distance)) return []
    return [{ ...entry, exercise: next, raw_text: formatExercise(next), original_text: entry.original_text ?? entry.raw_text }]
  })
