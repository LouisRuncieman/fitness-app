import { formatExercise } from './exercise'
import { exerciseOf } from './history'
import { curatedName, libraryName } from './library'
import { isExercise, type LogEntry } from './log'
import { asStored } from './units'

/** Left over from a whole sentence, where the numbers may be of something else. */
const IS_STORY = /\d|\b(warm|then|rest|after|before|plus|and)\b/i

/** An entry from before the log had fields, if there is no doubt about what it was. */
function readText(entry: LogEntry) {
  const exercise = exerciseOf(entry)
  return exercise && curatedName(exercise.name) && !IS_STORY.test(exercise.notes ?? '') ? exercise : undefined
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
    const next = asStored(exercise)
    if (!next.name || (entry.exercise && next.name === exercise.name && next.distance === exercise.distance)) return []
    return [{ ...entry, exercise: next, raw_text: formatExercise(next), original_text: entry.original_text ?? entry.raw_text }]
  })

/** Those that only the owner can say the exercise of: not in the list, or one sentence about several things. The latest first. */
export const unclear = (entries: LogEntry[]): { date: string; text: string }[] =>
  entries
    .filter((entry) => isExercise(entry) && (entry.exercise ? !libraryName(entry.exercise.name) : !readText(entry) && !isOwn(entry)))
    .map(({ date, raw_text }) => ({ date, text: raw_text }))
    .sort((a, b) => b.date.localeCompare(a.date))

/** One of the owner's own, in so many words. */
function isOwn(entry: LogEntry): boolean {
  const { name = '', notes = '' } = exerciseOf(entry) ?? {}
  return !!libraryName(name) && !IS_STORY.test(notes)
}
