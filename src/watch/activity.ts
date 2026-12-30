import { exerciseOf } from '../log/history'
import type { LogEntry } from '../log/log'
import type { ProgramDay, TrainingType } from '../program/program'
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
const family = ({ type }: { type: TrainingType }) => (type === 'running' || type === 'yoga' ? type : 'gym')

/** A tick or a time typed in says that something was done, but not what. */
const isUnnamed = ({ minimum, summary }: LogEntry) => Boolean(minimum || summary)

function activityOf(entry: LogEntry): Activity | undefined {
  if (isUnnamed(entry)) return undefined
  if (entry.watch) return counts[entry.watch.kind] ?? GYM
  const name = exerciseOf(entry)?.name ?? ''
  if (/\b(run|runs|running|jog)\b/i.test(name)) return RUN
  return /\byoga\b/i.test(name) ? YOGA : GYM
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
  const wasDone = others.length < done.length || entries.some(isUnnamed)
  if (isPast && !wasDone && others[0]) return { main: others[0], extras: others.slice(1), replaced: true }
  return { main: { label: plan.session, type: plan.type }, extras: others, replaced: false }
}
