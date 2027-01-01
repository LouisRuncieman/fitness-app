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

/** How far a column leans to the right for its height: as much as the lines of running and calisthenics do. */
export const LEAN = 54 / 140
const ANGLE = Math.PI / 2 + Math.atan(LEAN)
const DEGREES = `${((ANGLE * 180) / Math.PI).toFixed(2)}deg`
/** All the way across the closed card (see .pattern-box), so that it stays where it is when the card opens. */
const LENGTH = `(${(Math.sin(ANGLE) * 100).toFixed(2)}cqw + ${(-Math.cos(ANGLE) * 100).toFixed(2)}cqh)`
/** How much of a column's width runs into the next. */
const SOFT = 0.85
const STEPS = 8
const range = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS)
const ease = (part: number) => part * part * (3 - 2 * part)
/** Where a part of the change is that comes after so many columns. */
const stop = (after: number, part: number, columns: number) => `calc(${LENGTH} * ${((after - SOFT / 2 + SOFT * part) / columns).toFixed(4)})`

/** Between two colours the straight way goes grey and the way round the colour circle adds a third one, so it is some of both, and a little lighter. */
function between(from: string, to: string, part: number): string {
  const share = `${(ease(part) * 100).toFixed(1)}%`
  const mixed = `color-mix(in oklab, color-mix(in oklab, var(--${from}), var(--${to}) ${share}), color-mix(in oklch, var(--${from}), var(--${to}) ${share}) 30%)`
  return `oklab(from ${mixed} calc(l + ${(0.04 * Math.sin(part * Math.PI)).toFixed(4)}) a b)`
}

/** The colours of a day with several types run into each other. Undefined for one type, which has its own colour. */
export function blendOf(types: TrainingType[]): string | undefined {
  if (types.length < 2) return undefined
  const stops = types.slice(1).flatMap((type, index) => range.map((part) => `${between(types[index]!, type, part)} ${stop(index + 1, part, types.length)}`))
  return `linear-gradient(${DEGREES}, ${stops.join(', ')})`
}

/** For a phone whose web view cannot mix colours as above. It takes the last of the two that it knows. */
export const plainBlendOf = (types: TrainingType[]) => `linear-gradient(${DEGREES}, ${types.map((type) => `var(--${type})`).join(', ')})`

/** What shows of the lines of one column, as a mask: they fade where its colour does. */
export function zoneOf(index: number, columns: number): string {
  const edge = (after: number, isIn: boolean) => range.map((part) => `rgb(0 0 0 / ${(isIn ? ease(part) : 1 - ease(part)).toFixed(3)}) ${stop(after, part, columns)}`)
  return `linear-gradient(${DEGREES}, ${[...(index > 0 ? edge(index, true) : ['#000 0%']), ...(index < columns - 1 ? edge(index + 1, false) : ['#000 100%'])].join(', ')})`
}
