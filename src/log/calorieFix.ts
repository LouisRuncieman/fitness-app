import { exerciseOf } from './history'
import { editEntry, isExercise, type LogEntry } from './log'
import { updateEntry } from './storage'
import { isCardioMachine } from './units'

/*
 * One-off. A cardio machine could only be given a time, so calories went in there. Only the user knows which
 * number was which, so each is asked about and nothing changes by itself.
 *
 * To take it out again: this file, its test, screens/CalorieFix.vue and its line in HomeScreen.vue.
 */

const KEY = 'calorieFix'

interface Answers {
  /** When this version first ran. What was saved since had a field for calories, so it is not asked about. */
  since: string
  /** The ids of those that were a time. */
  kept: string[]
}

export function answers(): Answers {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Answers | null
    if (typeof saved?.since === 'string' && Array.isArray(saved.kept)) return saved
  } catch {
    // Damaged, so ask again.
  }
  return keep({ since: new Date().toISOString(), kept: [] })
}

function keep(next: Answers): Answers {
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export const keepAsTime = (ids: string[]) => keep({ ...answers(), kept: [...answers().kept, ...ids] })

/** What was typed for it. Digits came in from the right, as on a timer, so 45 was saved as "0:45". */
export const typedNumber = (time: string) => (/^\d+(:\d{2})+$/.test(time) ? time.replaceAll(':', '') : (/\d+/.exec(time)?.[0] ?? '')).replace(/^0+/, '')

/** Every number that would have been saved as this time. A 90 typed in became "1:30", as 130 did. */
export function typedReadings(time: string): string[] {
  const [, minutes, seconds] = /^(\d+):([0-3]\d)$/.exec(time) ?? []
  const carried = Number(minutes) > 0 ? [String((Number(minutes) - 1) * 100 + Number(seconds) + 60)] : []
  return [...carried, typedNumber(time)]
}

/** A run on a treadmill has a time, and that is what it is. */
const isAsked = (name: string) => isCardioMachine(name) && !/\brun\b/i.test(name)

export interface Doubt {
  entry: LogEntry
  name: string
  time: string
  distance?: string
}

/** The latest first. */
export function doubts(entries: LogEntry[], { since, kept }: Answers): Doubt[] {
  const known = new Set(kept)
  return entries
    .flatMap((entry) => {
      if (!isExercise(entry) || entry.logged_at >= since || known.has(entry.id)) return []
      const exercise = exerciseOf(entry)
      if (!exercise?.time || exercise.calories || !isAsked(exercise.name)) return []
      return [{ entry, name: exercise.name, time: exercise.time, ...(exercise.distance && { distance: exercise.distance }) }]
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date))
}

/** The time goes, and the number is calories. The line as it was stays beside it. */
export function asCalories(entry: LogEntry, calories: string): LogEntry {
  const exercise = exerciseOf(entry)!
  return { ...editEntry(entry, { ...exercise, time: '', calories }), original_text: entry.original_text ?? entry.raw_text }
}

export const wasCalories = (id: string, calories: string) => updateEntry(id, (entry) => (exerciseOf(entry)?.time ? asCalories(entry, calories) : entry))
