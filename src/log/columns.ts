import { isOwnWeight } from '../progress/lifts'
import { setsShown, type Lines } from './circuit'
import { formatLoad, parseExercise, type Exercise } from './exercise'
import { isCardioMachine, measuresOf } from './units'

/* Which numbers an exercise in the log is shown with, and what stands in each place. */

export type Column = 'sets' | 'reps' | 'weight' | 'distance' | 'time' | 'calories'
export const MEASURES = ['reps', 'weight', 'distance', 'time', 'calories'] as const
export type Measure = (typeof MEASURES)[number]

/** The numbers of an exercise, one column for each kind, so that what they are is said once. */
export function columnsOf(
  lines: Lines,
  exercises: Exercise[],
  { isInRounds, isOdd, fixed, kept }: { isInRounds: boolean; isOdd: boolean; fixed: boolean; kept: Record<string, Measure[]> },
): { key: Column; label: string }[] {
  const has = (key: Column) => exercises.some((exercise) => exercise[key])
  const isWanted = (key: Measure) => has(key) || (!fixed && lines.some(({ id }) => kept[id]?.includes(key)))
  const { planned } = lines[0]!
  const plan = planned ? parseExercise(planned) : undefined
  const usual = measuresOf(exercises[0]!.name)
  // Without any number yet, the plan says what it is measured in, or else the name.
  const wanted = [MEASURES.filter(isWanted), MEASURES.filter((key) => plan?.[key]), usual].find((keys) => keys.length > 0)!
  const isUsual = wanted.some((key) => usual.includes(key))
  /** Time, distance and calories are always there on a cardio machine, also once it is only read. */
  const isCardio = isCardioMachine(exercises[0]!.name)
  const isAlways = (key: Column) => isCardio && (key === 'distance' || key === 'time' || key === 'calories')
  const isShown = (key: Measure) => {
    if (isAlways(key)) return true
    if (wanted.includes(key) || (!fixed && plan?.[key]) || (isUsual && usual.includes(key))) return true
    // A lift has reps and a weight, and what goes far also takes time.
    if (key === 'weight') return wanted.includes('reps') && usual.includes('weight')
    // A plank with only a weight still has to say how long.
    if (usual.includes('time') && !usual.includes('distance') && wanted.join() === 'weight') return key === 'time'
    if (key === 'reps') return !isUsual && wanted.includes('weight') && wanted.length === 1
    return key === 'time' && wanted.length === 1 && wanted[0] === 'distance' && !usual.includes('weight')
  }
  // Three times 500 m is mostly three rows.
  const isGo = (isCardio || wanted.includes('distance') || wanted.includes('calories')) && !wanted.includes('reps') && !wanted.includes('weight')
  const showsSets = !isInRounds && (!isGo || isOdd || exercises.some(({ sets }) => sets && sets !== '1'))
  const keys: Column[] = [...(showsSets ? (['sets'] as const) : []), ...MEASURES.filter(isShown)]
  const weight = has('weight') && exercises.some((exercise) => /[a-z]/i.test(exercise.weight ?? '')) ? 'weight' : exercises.some(({ name }) => isOwnWeight(name)) ? '+ kg' : 'kg'
  return keys.filter((key) => !fixed || isAlways(key) || exercises.some((exercise) => valueOf(exercise, key))).map((key) => ({ key, label: key === 'weight' ? weight : key === 'calories' ? 'cal' : key }))
}
/** In a column that also has "bodyweight", a number says its own unit. */
export const textOf = (exercise: Exercise, key: Column, label: string) => {
  const value = valueOf(exercise, key)
  return label === 'weight' && value && /^[\d.,–-]+$/.test(value) ? `${value} kg` : value
}
export const valueOf = (exercise: Exercise, key: Column) => (key === 'sets' ? setsShown(exercise) : key === 'time' ? exercise.time && formatLoad({ name: '', time: exercise.time }) : exercise[key])
