import { hasUsualUnit } from './units'

/** "1:30", or "1:02:00" from an hour. Nothing for no time at all. */
export function clockOf(seconds: number): string {
  const whole = Math.round(seconds)
  if (!(whole > 0)) return ''
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
  const two = (part: number) => String(part).padStart(2, '0')
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`
}

const AMOUNT = /^(\d+(?:[.,]\d+)?)\s*([a-z]+)$/i
/** "500 m" is typed over as 500. Anything that is not one number with its unit stays whole. */
export const unitless = (distance = '') => AMOUNT.exec(distance.trim())?.[1] ?? distance

/** A bare number keeps the unit that was there. Without one, a run or machine has what the log makes of it. */
export function withUnit(typed: string, before: string | undefined, exercise: string): string {
  if (!/^\d+(?:[.,]\d+)?$/.test(typed)) return typed
  const unit = AMOUNT.exec(before?.trim() ?? '')?.[2]
  if (unit) return `${typed} ${unit}`
  return hasUsualUnit(exercise) ? typed : `${typed} ${/\b(cycling|cycle|bike ride)\b/i.test(exercise) ? 'km' : 'm'}`
}
