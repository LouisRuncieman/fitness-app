import { properName, tidy, type Exercise } from './exercise'

/** Distances are kept in one unit for each kind of cardio: metres on a machine, km for running. */
const MACHINE = /\b(rowing machine|ski erg|assault bike|stationary bike|elliptical)\b/i
const RUNNING = /\b(run|running|jog)\b/i
/** Short efforts, which are said in metres. */
const SHORT_RUN = /\b(shuttle|sprint)/i
export const onMachine = (name: string) => MACHINE.test(name)
/**
 * Machines that are logged by time, distance and calories, whichever they show. A treadmill's distance is in km, as
 * for any run. Going by the name, so the exercise list, which older versions fetch too, needs no new column.
 */
const CARDIO_MACHINE = /\b(rowing machine|ski erg|assault bike|stationary bike|elliptical|stair climber|treadmill)\b/i
export const isCardioMachine = (name: string) => CARDIO_MACHINE.test(name)
/** "45 cal", as it was kept in the distance before calories had a field of their own. */
const IN_CALORIES = /^(\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?)\s*(?:kcal|cals?|calories)$/i
/** Whether `inUsualUnit` knows what a bare number means. */
export const hasUsualUnit = (name: string) => MACHINE.test(name) || (RUNNING.test(name) && !SHORT_RUN.test(name))
/** The name of a machine and nothing else. */
const isMachine = (name: string) => MACHINE.exec(name)?.[0].length === name.length

/**
 * "5km" on the rower as "5000 m", and "800 m" run as "0.8 km". Calories, ranges and anything else stay as
 * typed, as does a small number on a machine without a unit, which could be km or minutes.
 */
export function inUsualUnit(name: string, distance: string): string {
  const match = /^(\d+(?:[.,]\d+)?)\s*(km|k|m)?$/i.exec(distance.trim())
  // "2,000 m" is two thousand, not 2.
  if (!match || /,\d{3}(?!\d)/.test(distance)) return distance
  const number = Number(match[1]!.replace(',', '.'))
  const unit = match[2]?.toLowerCase()
  if (MACHINE.test(name)) {
    if (!unit && number < 100) return distance
    return `${Math.round(unit === 'km' || unit === 'k' ? number * 1000 : number)} m`
  }
  if (!RUNNING.test(name) || SHORT_RUN.test(name)) return distance
  // Without a unit, nobody means a run of 100 km or more.
  const km = unit === 'm' || (!unit && number >= 100) ? number / 1000 : number
  return `${Math.round(km * 1000) / 1000} km`
}

const LOADED_CARRY = /\b(carry|sled|yoke)\b/i
const COVERED = /\b(walk|crawl|swimming|swim)$/i
const HELD = /\b(plank|hold|l-sit|wall sit|dead hang)\b/i
const TIMED = /\b(yoga|stretch|skipping|battle ropes)\b/i
/** The body alone. With a weight added it is an exercise of its own, such as Weighted Pull-up. */
const BODY = /^(?!.*\b(?:weighted|assisted|machine|band\w*)\b).*\b(?:(?:pull|chin|muscle)-?up|dip)s?$/i
/** What says how much of an exercise was done, going by its name. For most that is reps and weight. */
export function measuresOf(name: string): ('reps' | 'weight' | 'distance' | 'time' | 'calories')[] {
  if (LOADED_CARRY.test(name)) return ['weight', 'distance']
  if (isCardioMachine(name)) return ['distance', 'time', 'calories']
  if (MACHINE.test(name) || RUNNING.test(name) || SHORT_RUN.test(name) || COVERED.test(name)) return ['distance', 'time']
  if (HELD.test(name) && /\b(weighted|sandbag|plate|dumbbell|kettlebell)\b/i.test(name)) return ['weight', 'time']
  return HELD.test(name) || TIMED.test(name) ? ['time'] : BODY.test(name) ? ['reps'] : ['reps', 'weight']
}

const AMOUNT = String.raw`(\d+(?:[.,]\d+)?(?:\s*(?:km|k|m))?)`
const BEFORE = new RegExp(String.raw`^${AMOUNT}\s+(\D+)$`, 'i')
const AFTER = new RegExp(String.raw`^(\D+?)\s+${AMOUNT}$`, 'i')

/** An exercise as it is kept: its usual name, a cardio distance in its usual unit, and calories as calories. "1100 skierg" is Ski Erg, 1100 m. */
export function asStored(typed: Exercise): Exercise {
  let { name, distance } = typed
  if (!distance) {
    const before = BEFORE.exec(name.trim())
    const after = AFTER.exec(name.trim())
    const [amount, rest] = before ? [before[1]!, before[2]!] : after ? [after[2]!, after[1]!] : []
    // Only what can be nothing but a distance: "20 min assault bike" and "ski erg intervals 5" stay whole.
    const isDistance = amount && (/[km]$/i.test(amount) || Number(amount.replace(',', '.')) >= 100)
    if (rest && isDistance && isMachine(properName(rest))) [name, distance] = [rest, amount]
  }
  name = properName(name)
  const calories = !typed.calories && distance ? IN_CALORIES.exec(distance.trim())?.[1] : undefined
  // Tidied, so that its fields stand in the same order as on one typed this way: a restore compares them as text.
  if (calories) return tidy({ ...typed, name, distance: '', calories })
  return { ...typed, name, ...(distance && { distance: inUsualUnit(name, distance) }) }
}
