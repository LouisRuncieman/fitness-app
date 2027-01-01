import { exerciseOf } from '../log/history'
import type { LogEntry } from '../log/log'
import { TRAINING_TYPES, typeName, type ProgramDay, type TrainingType } from '../program/program'
import settings from '../settings.json'
import type { Counts } from './workout'

export const counts = settings.watch.counts as Counts

interface Activity {
  label: string
  type: TrainingType
}

export interface DayActivity {
  /** What the day is called. Undefined if nothing was planned or done. */
  main?: Activity
  /** Done as well. */
  extras: Activity[]
  /** On a past day, something else was done in place of the plan. */
  replaced: boolean
}

const RUN: Activity = { label: 'Run', type: 'running' }
const YOGA: Activity = { label: 'Yoga', type: 'yoga' }
const GYM: Activity = { label: 'Gym', type: 'powerlifting' }
const UNNAMED: Activity = { label: 'Workout', type: 'conditioning' }

/** Lifting, circuits and rowing all happen in one gym session, so only runs and yoga stand apart. */
export const family = ({ type }: { type: TrainingType }) => (type === 'running' || type === 'yoga' ? type : 'gym')

/** A run or yoga from the watch is all there is to log of it. The exercises of a gym session are logged by hand. */
export const isLoggedByWatch = ({ watch }: LogEntry) => !!watch && !!counts[watch.kind] && family(counts[watch.kind]!) !== 'gym'

const RUN_NAME = /\b(runs?|running|ran|jog(s|ged|ging)?|treadmill|parkrun|strides)\b/i
// A line that starts with a distance, such as "5km 28 min", is a run unless it names another sport.
const OTHER_SPORT = /\b(row(s|ed|ing|er)?|erg|bik(e|ed|ing)|cycl\w*|ski\w*|sw[iau]m\w*|walk\w*)\b/i
export const isRun = (name: string) => RUN_NAME.test(name) || (/^\d+([.,]\d+)?\s*km?\b/i.test(name) && !OTHER_SPORT.test(name))

/** Undefined if there is no telling what it was, such as a tick, or typed text like "Stretching". */
function activityOf(entry: LogEntry): Activity | undefined {
  if (entry.watch) return counts[entry.watch.kind] ?? GYM
  const exercise = exerciseOf(entry)
  if (!exercise) return undefined
  if (isRun(exercise.name)) return RUN
  if (/\byoga\b/i.test(exercise.name)) return YOGA
  return exercise.sets || exercise.reps || exercise.weight ? GYM : undefined
}

/** Names a day after what was done, so a run on a squat day shows up. Until the day is over, the plan still counts. */
export function dayActivity(plan: ProgramDay | undefined, entries: LogEntry[], isPast: boolean): DayActivity {
  // The watch first, because it knows a better name than "Gym".
  const all = [...entries.filter(({ watch }) => watch), ...entries.filter(({ watch }) => !watch)].flatMap((entry) => activityOf(entry) ?? [])
  const done = all.filter((activity, index) => all.findIndex((other) => family(other) === family(activity)) === index)
  if (!plan) {
    const main = done[0] ?? (entries.length > 0 ? UNNAMED : undefined)
    return { ...(main && { main }), extras: done.slice(1), replaced: false }
  }

  const others = done.filter((activity) => family(activity) !== family(plan))
  // What cannot be named was most likely the plan.
  const wasDone = others.length < done.length || entries.some((entry) => !activityOf(entry))
  if (isPast && !wasDone && others[0]) return { main: others[0], extras: others.slice(1), replaced: true }
  return { main: { label: plan.session, type: plan.type }, extras: others, replaced: false }
}

/** The types of a day, always in the same order, whichever came first. */
export const typesOf = ({ main, extras }: Pick<DayActivity, 'main' | 'extras'>): TrainingType[] =>
  TRAINING_TYPES.filter((type) => [main, ...extras].some((activity) => activity?.type === type))
    // The two old names for weight training are named once.
    .filter((type, index, found) => found.findIndex((other) => typeName(other) === typeName(type)) === index)

/** Their colours run into each other, over `length` if that is not the whole box. Undefined for one type, which has its own colour. */
export const blend = (day: Pick<DayActivity, 'main' | 'extras'>, length?: string) => blendOf(typesOf(day), length)
export function blendOf(types: TrainingType[], length?: string): string | undefined {
  return types.length > 1 ? `linear-gradient(115deg, ${types.map((type, index) => `var(--${type})${length ? ` calc(${length} * ${index / (types.length - 1)})` : ''}`).join(', ')})` : undefined
}
