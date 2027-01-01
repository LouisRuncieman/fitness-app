import { formatExercise, properName } from './exercise'
import { isExercise, type LogEntry } from './log'

/**
 * The entries whose exercise is written another way than the library has it, as they should read now.
 * The wording from before stays on each.
 */
export const renamed = (entries: LogEntry[]): LogEntry[] =>
  entries.flatMap((entry) => {
    const { exercise } = entry
    if (!exercise || !isExercise(entry)) return []
    const name = properName(exercise.name)
    if (!name || name === exercise.name) return []
    const next = { ...exercise, name }
    return [{ ...entry, exercise: next, raw_text: formatExercise(next), original_text: entry.original_text ?? entry.raw_text }]
  })
