import { minutesOf, type Exercise } from '../log/exercise'
import type { LogContents, LogEntry } from '../log/log'
import { changeChosen } from '../log/storage'
import { counts, family, isRun } from './activity'

/*
 * A workout whose time was typed in by hand, and the watch's own of the same day and kind. Only one is wanted.
 * A typed gym session and a run from the watch are two workouts, and both stay.
 */

export interface Double {
  /** The day and the kind of training. */
  key: string
  date: string
  typed: LogEntry[]
  watch: LogEntry[]
}

function kindOf({ watch, exercise }: LogEntry): string {
  if (watch) return family(counts[watch.kind] ?? { type: 'powerlifting' })
  const name = exercise?.name ?? ''
  // Without a name of its own, a distance says it was run.
  if (isRun(name) || (name === 'Workout' && exercise?.distance)) return 'running'
  return /\byoga\b/i.test(name) ? 'yoga' : 'gym'
}

/** The newest first. */
export function doublesIn(entries: LogEntry[]): Double[] {
  const found = new Map<string, Double>()
  for (const entry of entries) {
    if (!entry.watch && !entry.summary) continue
    const key = `${entry.date} ${kindOf(entry)}`
    const double = found.get(key) ?? { key, date: entry.date, typed: [], watch: [] }
    found.set(key, double)
    ;(entry.watch ? double.watch : double.typed).push(entry)
  }
  return [...found.values()].filter(({ typed, watch }) => typed.length > 0 && watch.length > 0 && !hasOnlyDistance(typed, watch)).sort((a, b) => b.date.localeCompare(a.date))
}

/** A typed distance that the watch does not have, as on some treadmills, is what the run numbers go by. Both stay. */
const hasOnlyDistance = (typed: LogEntry[], watch: LogEntry[]) =>
  kindOf(typed[0]!) === 'running' && typed.some(({ exercise }) => exercise?.distance) && !watch.some((entry) => (entry.watch!.metres ?? 0) >= 500)

const seconds = (entry: LogEntry) => entry.watch?.seconds ?? (minutesOf(entry.exercise?.time) ?? 0) * 60
const total = (entries: LogEntry[]) => entries.reduce((sum, entry) => sum + seconds(entry), 0)
/** Keeping the watch's would make the day's training shorter. */
export const isShorter = ({ typed, watch }: Double) => total(watch) < total(typed)

/** What was said about the workouts that go moves to the longest one that stays. */
function withWordsOf(kept: LogEntry[], gone: LogEntry[]): LogEntry | undefined {
  const to = [...kept].sort((a, b) => seconds(b) - seconds(a))[0]!
  const exercise: Exercise = { ...to.exercise, name: to.exercise?.name ?? gone[0]!.exercise?.name ?? 'Workout' }
  const said = gone.flatMap((entry) => entry.exercise ?? [])
  exercise.rpe ??= said.map(({ rpe }) => rpe).find(Boolean)
  const distance = to.watch?.metres || exercise.distance ? undefined : said.map((one) => one.distance).find(Boolean)
  const calories = exercise.calories ? undefined : said.map((one) => one.calories).find(Boolean)
  const other = said.map(({ rpe }) => rpe).find((rpe) => rpe && rpe !== exercise.rpe)
  const notes = [...new Set([exercise.notes, ...said.map((one) => one.notes), other && `RPE ${other}`, distance, calories && `${calories} cal`].filter(Boolean))].join(' · ')
  if (notes) exercise.notes = notes
  if (!exercise.rpe) delete exercise.rpe
  return exercise.rpe === to.exercise?.rpe && exercise.notes === to.exercise?.notes ? undefined : { ...to, exercise }
}

/** Keeps one of the two in each of these, in one write. */
export const keepOne = (keys: string[], keep: 'watch' | 'typed') =>
  changeChosen(({ entries }: LogContents) => {
    const chosen = doublesIn(entries)
      .filter(({ key }) => keys.includes(key))
      .map(({ typed, watch }) => (keep === 'watch' ? { kept: watch, gone: typed } : { kept: typed, gone: watch }))
    return {
      entries: chosen.flatMap(({ kept, gone }) => withWordsOf(kept, gone) ?? []),
      gone: chosen.flatMap(({ gone }) => gone.map(({ id }) => id)),
      orders: [],
    }
  })
