import type { BodyDay } from '../log/log'
import { addDays, formatDate } from '../program/program'
import { mean } from '../progress/days'

/*
 * Weight, blood pressure and the other measurements that do not come from training or sleep. Not everyone
 * measures all of them, so one is only shown once there is a number for it.
 */

export type MeasureKey = 'weight' | 'bodyFat' | 'systolic' | 'diastolic' | 'calories' | 'floors' | 'breaths' | 'oxygen'
type Body = ReadonlyMap<string, BodyDay>

export interface Measure {
  /** For Settings. */
  name: string
  /** Above its chart. */
  title: string
  format: (value: number) => string
  /** Counted through the day, so today's number is not the whole one yet. */
  isTotal?: true
  about: string
}

const fixed = (digits: number, unit: string) => (value: number) => `${(Math.round(value * 10 ** digits) / 10 ** digits).toLocaleString('en-GB')}${unit}`

export const MEASURES: Record<MeasureKey, Measure> = {
  weight: { name: 'Weight', title: 'Weight', format: fixed(1, ' kg'), about: 'It goes up and down by a kilo or two with food and water, so look at weeks.' },
  bodyFat: { name: 'Body fat', title: 'Body fat', format: fixed(1, '%'), about: 'Scales only estimate this. The direction says more than the number.' },
  systolic: { name: 'Blood pressure', title: 'Blood pressure, upper number', format: fixed(0, ''), about: 'In mmHg, the pressure as the heart beats.' },
  diastolic: { name: 'Blood pressure, lower', title: 'Blood pressure, lower number', format: fixed(0, ''), about: 'In mmHg, the pressure between two beats.' },
  calories: { name: 'Active calories', title: 'Active calories', format: fixed(0, ''), isTotal: true, about: 'Burned by moving, on top of what your body uses at rest. A watch only estimates this.' },
  floors: { name: 'Floors climbed', title: 'Floors climbed', format: fixed(0, ''), isTotal: true, about: 'One is about three metres up.' },
  breaths: { name: 'Breathing rate', title: 'Breathing rate', format: fixed(1, ''), about: 'Breaths a minute, on average. It hardly changes from day to day when you are well.' },
  oxygen: { name: 'Blood oxygen', title: 'Blood oxygen', format: fixed(0, '%'), about: 'On average. A watch is not a medical device, and a loose strap reads too low.' },
}
export const MEASURE_KEYS = Object.keys(MEASURES) as MeasureKey[]

export interface Known {
  date: string
  value: number
}

/** Every day with a number, oldest first. */
export const knownOf = (body: Body, key: MeasureKey | 'vo2Max', today: string): Known[] =>
  [...body].flatMap(([date, day]) => (day[key] !== undefined && date <= today ? [{ date, value: day[key] }] : [])).sort((a, b) => a.date.localeCompare(b.date))

/** For what is only measured now and then. `before` is from about a month earlier. Undefined if the latest one is older than `days`. */
export function latestOf(body: Body, key: MeasureKey | 'vo2Max', today: string, days: number): (Known & { before?: number }) | undefined {
  const known = knownOf(body, key, today)
  const latest = known.at(-1)
  if (!latest || latest.date < addDays(today, -days)) return undefined
  const before = known.filter(({ date }) => date <= addDays(latest.date, -28) && date >= addDays(latest.date, -42)).at(-1)
  return { ...latest, ...(before && { before: before.value }) }
}

export interface BodyCard {
  icon: 'weight' | 'pressure' | 'calories' | 'floors' | 'breaths'
  title: string
  value: string
  text: string
  more?: string
}

/** Weighing once a month is still using it. */
export const MEASURED_DAYS = 30

/** A day without any floors is not stored, so their average is only of the days with some. */
const AVERAGE_DAY = { calories: 'an average day', floors: 'a day with some' }

/** The cards for Home: only of what was measured lately. */
export function bodyCards(body: Body, today: string): BodyCard[] {
  const day = (date: string) => (date === today ? 'today' : date === addDays(today, -1) ? 'yesterday' : formatDate(date, today))
  const format = (key: MeasureKey, value: number) => MEASURES[key].format(value)
  const measured = (key: MeasureKey) => latestOf(body, key, today, MEASURED_DAYS)
  /** One from days ago would say nothing about now. */
  const daily = (key: MeasureKey) => latestOf(body, key, today, 1)
  const card = (icon: BodyCard['icon'], title: string, value: string, text: string, more?: string): BodyCard => ({ icon, title, value, text, ...(more && { more }) })

  const cards: BodyCard[] = []
  const [weight, fat, upper, lower] = [measured('weight'), measured('bodyFat'), measured('systolic'), measured('diastolic')]
  if (weight) {
    const change = weight.before === undefined ? undefined : Math.round((weight.value - weight.before) * 10) / 10
    const text = change === undefined ? day(weight.date) : change === 0 ? 'the same as a month before' : `${change > 0 ? 'up' : 'down'} ${format('weight', Math.abs(change))} from a month before`
    cards.push(card('weight', 'Weight', format('weight', weight.value), text, fat && `Body fat ${format('bodyFat', fat.value)}`))
  }
  if (upper && lower?.date === upper.date) cards.push(card('pressure', 'Blood pressure', `${format('systolic', upper.value)}/${format('diastolic', lower.value)}`, day(upper.date)))
  for (const key of ['calories', 'floors'] as const) {
    const latest = daily(key)
    if (!latest) continue
    const before = mean(knownOf(body, key, today).flatMap(({ date, value }) => (date < today && date >= addDays(today, -7) ? [value] : [])))
    cards.push(card(key, MEASURES[key].title, format(key, latest.value), day(latest.date), before === undefined ? undefined : `${format(key, before)} on ${AVERAGE_DAY[key]}`))
  }
  const [breaths, oxygen] = [daily('breaths'), daily('oxygen')]
  if (breaths) cards.push(card('breaths', 'Breathing rate', format('breaths', breaths.value), `a minute, ${day(breaths.date)}`, oxygen && `Blood oxygen ${format('oxygen', oxygen.value)}`))
  else if (oxygen) cards.push(card('breaths', 'Blood oxygen', format('oxygen', oxygen.value), day(oxygen.date)))
  return cards
}
