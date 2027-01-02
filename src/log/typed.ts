import { hasUsualUnit, onMachine } from './units'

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

/**
 * A bare number keeps the unit that was there, unless it can only be meant in another: 800 typed over a run of
 * "5 km" is 800 m, and 5 over a rower's "5000 m" stays as typed, as both would in an empty box.
 */
export function withUnit(typed: string, before: string | undefined, exercise: string): string {
  if (!/^\d+(?:[.,]\d+)?$/.test(typed)) return typed
  const unit = AMOUNT.exec(before?.trim() ?? '')?.[2]
  const number = Number(typed.replace(',', '.'))
  // The same line as inUsualUnit draws: nobody means a run of 100 km, or a row of under 100 m.
  if (unit === 'km' && number >= 100 && hasUsualUnit(exercise)) return `${typed} m`
  if (unit === 'm' && number < 100 && onMachine(exercise)) return typed
  if (unit) return `${typed} ${unit}`
  return hasUsualUnit(exercise) ? typed : `${typed} ${/\b(cycling|cycle|bike ride)\b/i.test(exercise) ? 'km' : 'm'}`
}
