import { exerciseOf } from '../log/history'
import { formatLoad, LOAD_FIELDS, sameExercise, type Exercise } from '../log/exercise'
import { isExercise, type LogEntry } from '../log/log'
import { asStored, measuresOf } from '../log/units'
import { isRun } from '../watch/activity'
import { formatDuration } from '../watch/workout'
import type { Amounts, EventExercise } from './goals'

/* What was done of each exercise of a competition: what the user typed, or else what the log of that day says. */

export type Field = (typeof LOAD_FIELDS)[number]

const isEmpty = (amounts: Amounts | undefined) => !LOAD_FIELDS.some((field) => amounts?.[field]?.trim())

/** A number with no unit is kilometres, as a run is kept. */
function metresOf(text = ''): number | undefined {
  const found = /(\d+(?:[.,]\d+)?)\s*(km|k|mi|m)?\b/i.exec(text)
  if (!found) return undefined
  const unit = found[2]?.toLowerCase() ?? 'km'
  return Number(found[1]!.replace(',', '.')) * (unit === 'm' ? 1 : unit === 'mi' ? 1609.34 : 1000)
}

const amountsOf = (exercise: Exercise): Amounts => Object.fromEntries(LOAD_FIELDS.flatMap((field) => (exercise[field] ? [[field, exercise[field]]] : [])))

/** How far from the event's distance a run may be and still be the race. */
const NEAR = 0.25

/** The run closest to the distance of the event, so a warm-up is not taken for it. */
function runResult({ name, target }: EventExercise, day: LogEntry[]): Amounts | undefined {
  const watched = day.flatMap(({ watch }) => (watch?.kind.startsWith('running') && watch.metres ? [{ metres: watch.metres, amounts: { distance: `${(watch.metres / 1000).toFixed(2)} km`, time: formatDuration(watch.seconds) } }] : []))
  const typed = day.filter(isExercise).flatMap((entry) => {
    const exercise = exerciseOf(entry)
    const metres = exercise && isRun(exercise.name) ? metresOf(exercise.distance) : undefined
    return metres && exercise!.time ? [{ metres, amounts: amountsOf(exercise!) }] : []
  })
  const runs = watched.length > 0 ? watched : typed
  const aim = metresOf(target?.distance) ?? metresOf(/\d+\s*km?\b/i.exec(name)?.[0])
  if (!aim) return runs.length === 1 ? runs[0]!.amounts : undefined
  const closest = [...runs].sort((a, b) => Math.abs(a.metres - aim) - Math.abs(b.metres - aim))[0]
  return closest && Math.abs(closest.metres - aim) <= aim * NEAR ? closest.amounts : undefined
}

/** One line of the log, or the heaviest of those with the reps aimed for. Anything less clear is left for the user. */
function liftResult({ name, target }: EventExercise, day: LogEntry[]): Amounts | undefined {
  const lines = day.filter(isExercise).flatMap((entry) => {
    const exercise = exerciseOf(entry)
    return exercise && sameExercise(exercise.name, name) && !isEmpty(amountsOf(exercise)) ? [exercise] : []
  })
  if (lines.length === 1) return amountsOf(lines[0]!)
  const ofReps = lines.filter(({ reps }) => target?.reps && reps === target.reps)
  if (ofReps.length === 0 || ofReps.some(({ weight }) => Number.isNaN(parseFloat(weight ?? '')))) return undefined
  return amountsOf(ofReps.sort((a, b) => parseFloat(b.weight!) - parseFloat(a.weight!))[0]!)
}

/** Never stored unless typed, so a later sync cannot take the place of what the user wrote. `day` is the log of the competition's date. */
export function resultOf(exercise: EventExercise, day: LogEntry[]): Amounts {
  // Once typed, also when emptied again, or a box would fill itself while it is being changed.
  if (exercise.result) return exercise.result
  return (isRun(exercise.name) ? runResult(exercise, day) : liftResult(exercise, day)) ?? {}
}

/** The boxes that suit the exercise, as in the log, and any other that has something in it. */
export function fieldsOf({ name, target }: EventExercise, result: Amounts): Field[] {
  const usual: readonly string[] = measuresOf(name)
  return LOAD_FIELDS.filter((field) => usual.includes(field) || (field === 'sets' && usual.includes('reps')) || target?.[field] || result[field])
}

/** In the exercise's usual unit, as the log has it: a run of "3" is 3 km. */
export const storedAmounts = (name: string, amounts: Amounts): Amounts => amountsOf(asStored({ name, ...amounts }))

export const amountsText = (name: string, amounts: Amounts | undefined) => (isEmpty(amounts) ? '' : formatLoad({ name: '', ...storedAmounts(name, amounts!) }))
