import { formatExercise, type Exercise } from './exercise'
import { byDate, type LogEntry } from './log'

/*
 * "10,7,7,7,5" is short for five sets. The log keeps a number of reps, so such a list is kept as one line
 * for each run of the same number: 1×10, 3×7, 1×5.
 */

const LIST = /^\d+(\s*,\s*\d+)+$/

/** The runs of the list. The exercise as it is if its reps are no list, or if the sets say something else than the list does. */
export function setsApart(exercise: Exercise): Exercise[] {
  const reps = exercise.reps?.trim() ?? ''
  if (!LIST.test(reps)) return [exercise]
  const listed = reps.split(',').map((count) => count.trim())
  const sets = exercise.sets?.trim()
  if (sets && sets !== '1' && Number(sets) !== listed.length) return [exercise]
  const runs: { reps: string; sets: number }[] = []
  for (const count of listed) {
    const last = runs.at(-1)
    if (last?.reps === count) last.sets++
    else runs.push({ reps: count, sets: 1 })
  }
  const { notes, ...rest } = exercise
  return runs.map((run, index) => ({ ...rest, sets: String(run.sets), reps: run.reps, ...(index === 0 && notes && { notes }) }))
}

/** The ids of the lines after the first are made from its own, so the same list always gives the same ones. */
export const partId = (id: string, index: number) => (index === 0 ? id : `${id}.${index + 1}`)

/** The saved entries with a list, as they should be: the lines to add, and the order of their days. */
export function listsApart(entries: LogEntry[]): { entries: LogEntry[]; gone: string[]; orders: [date: string, ids: string[]][] } {
  const added: LogEntry[] = []
  const orders: [date: string, ids: string[]][] = []
  for (const [date, day] of byDate(entries)) {
    let isChanged = false
    const ids = day.flatMap((entry) => {
      const parts = entry.exercise && !entry.watch ? setsApart(entry.exercise) : []
      if (parts.length === 0 || parts[0] === entry.exercise) return [entry.id]
      isChanged = true
      const original_text = entry.original_text ?? entry.raw_text
      return parts.map((exercise, index) => {
        const id = partId(entry.id, index)
        added.push({ ...entry, id, exercise, raw_text: formatExercise(exercise), original_text, ...(index > 0 && { extra: true as const }) })
        return id
      })
    })
    if (isChanged) orders.push([date, ids])
  }
  return { entries: added, gone: [], orders }
}
