import { properName, type Exercise } from './exercise'

/** Distances are kept in one unit for each kind of cardio: metres on a machine, km for running. */
const MACHINE = /\b(rowing machine|ski erg|assault bike|stationary bike|elliptical)\b/i
const RUNNING = /\b(run|running|jog|sprint)\b/i
export const onMachine = (name: string) => MACHINE.test(name)

/** "5km" on the rower as "5000 m", and "800 m" run as "0.8 km". Calories, ranges and anything else stay as typed. */
export function inUsualUnit(name: string, distance: string): string {
  const match = /^(\d+(?:[.,]\d+)?)\s*(km|k|m)?$/i.exec(distance.trim())
  if (!match) return distance
  const number = Number(match[1]!.replace(',', '.'))
  const unit = match[2]?.toLowerCase()
  if (MACHINE.test(name)) return `${Math.round(unit === 'km' || unit === 'k' ? number * 1000 : number)} m`
  if (!RUNNING.test(name)) return distance
  // Without a unit, nobody means a run of 100 km or more.
  const km = unit === 'm' || (!unit && number >= 100) ? number / 1000 : number
  return `${Math.round(km * 1000) / 1000} km`
}

const AMOUNT = String.raw`(\d+(?:[.,]\d+)?(?:\s*(?:km|k|m))?)`
const BEFORE = new RegExp(String.raw`^${AMOUNT}\s+(\D+)$`, 'i')
const AFTER = new RegExp(String.raw`^(\D+?)\s+${AMOUNT}$`, 'i')

/** An exercise as it is kept: its usual name, and a cardio distance in its usual unit. "1100 skierg" is Ski Erg, 1100 m. */
export function asStored(typed: Exercise): Exercise {
  let { name, distance } = typed
  if (!distance) {
    const before = BEFORE.exec(name.trim())
    const after = AFTER.exec(name.trim())
    const [amount, rest] = before ? [before[1]!, before[2]!] : after ? [after[2]!, after[1]!] : []
    if (rest && onMachine(properName(rest))) [name, distance] = [rest, amount]
  }
  name = properName(name)
  return { ...typed, name, ...(distance && { distance: inUsualUnit(name, distance) }) }
}
