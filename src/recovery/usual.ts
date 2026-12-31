import type { Night } from '../log/log'
import { addDays } from '../program/program'
import { mean } from '../progress/days'
import settings from '../settings.json'

export type Nights = ReadonlyMap<string, Night>
export interface Band {
  low: number
  high: number
}

const { usualDays, usualSpread, leastNights, leastHours } = settings.recovery

/** Smaller differences are noise, even for someone who hardly varies. */
const LEAST_SPREAD = { asleep: 30, pulse: 2, hrv: 5 }
type Measure = keyof typeof LEAST_SPREAD

const isWhole = ({ asleep }: Night) => asleep >= leastHours * 60

/** Without very short nights, which can be only a nap, so they say nothing about what is usual. */
export const wholeNights = (nights: Nights): Nights => new Map([...nights].filter(([, night]) => isWhole(night)))

/** The app's own reading of the night, or the watch's if that is there far more often. One of them only, because they differ. */
export function pulseSource(nights: Nights): 'pulse' | 'resting' {
  const count = (key: 'pulse' | 'resting') => [...nights.values()].filter((night) => night[key] !== undefined).length
  return count('resting') > 2 * count('pulse') ? 'resting' : 'pulse'
}

const valueOf = (night: Night | undefined, measure: Measure, source: 'pulse' | 'resting') => night?.[measure === 'pulse' ? source : measure]

/** What is usual before a day: around the average of the weeks before it. Undefined until there are enough nights. */
export function usualBefore(nights: Nights, date: string, measure: Measure, source = pulseSource(nights)): Band | undefined {
  const values: number[] = []
  for (let back = 1; back <= usualDays; back++) {
    const value = valueOf(nights.get(addDays(date, -back)), measure, source)
    if (value !== undefined) values.push(value)
  }
  if (values.length < leastNights) return undefined
  const middle = mean(values)!
  // One standard deviation would call every third night unusual.
  const spread = Math.max(LEAST_SPREAD[measure], usualSpread * Math.sqrt(mean(values.map((value) => (value - middle) ** 2))!))
  return { low: middle - spread, high: middle + spread }
}

export interface Reading {
  value: number
  usual?: Band
  /** Outside what is usual, on the side of tiredness. */
  isSign: boolean
}

export interface Recovery {
  asleep: Reading
  pulse?: Reading
  hrv?: Reading
  /** Undefined until something is known to be usual. */
  signs?: number
  /** Too short to compare: a very bad night, or only a nap. */
  isShort?: boolean
}

/** One night next to the ones before it. */
export function recoveryOn(all: Nights, date: string): Recovery | undefined {
  const night = all.get(date)
  if (!night) return undefined
  if (!isWhole(night)) return { asleep: { value: night.asleep, isSign: false }, isShort: true }
  const nights = wholeNights(all)
  const source = pulseSource(nights)
  const read = (measure: Measure): Reading | undefined => {
    const value = valueOf(night, measure, source)
    if (value === undefined) return undefined
    const usual = usualBefore(nights, date, measure, source)
    // A calm heart is low, and good sleep and variability are high.
    return { value, ...(usual && { usual }), isSign: !!usual && (measure === 'pulse' ? value > usual.high : value < usual.low) }
  }
  const [asleep, pulse, hrv] = [read('asleep')!, read('pulse'), read('hrv')]
  const known = [asleep, pulse, hrv].filter((reading) => reading?.usual)
  return { asleep, ...(pulse && { pulse }), ...(hrv && { hrv }), ...(known.length > 0 && { signs: known.filter((reading) => reading!.isSign).length }) }
}

export function hoursText(minutes: number): string {
  const total = Math.round(minutes)
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`
}

/** Such as "less than usual". Empty until it is known what is usual. */
export const compared = ({ value, usual }: Reading, less: string, more: string): string =>
  !usual ? '' : value < usual.low ? `${less} than usual` : value > usual.high ? `${more} than usual` : 'as usual'
