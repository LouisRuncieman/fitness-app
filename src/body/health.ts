import { Health, type HealthDataType, type HealthSample } from '@capgo/capacitor-health'
import { Capacitor } from '@capacitor/core'
import type { BodyDay } from '../log/log'
import { readLog, saveBody } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { mean } from '../progress/days'
import { createQueue } from '../queue'
import settings from '../settings.json'
import { MEASURE_KEYS, type MeasureKey } from './measures'

/* Weight and the other measurements, from Health Connect. Steps and sleep are read elsewhere. */

/** A scale or blood pressure meter can send the last days late, and the last known day was read before it was over. */
const REPEAT_DAYS = 3

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits
const latest = (samples: HealthSample[]) => samples.reduce((last, sample) => (sample.startDate >= last.startDate ? sample : last))

interface Reading {
  type: HealthDataType
  /** The first tells from when on it has to be read again. */
  keys: [MeasureKey, ...MeasureKey[]]
  /** What the samples of one day say. There is at least one. */
  read: (samples: HealthSample[]) => BodyDay
}

const READINGS: Reading[] = [
  { type: 'weight', keys: ['weight'], read: (samples) => ({ weight: round(latest(samples).value, 1) }) },
  { type: 'bodyFat', keys: ['bodyFat'], read: (samples) => ({ bodyFat: round(latest(samples).value, 1) }) },
  {
    type: 'bloodPressure',
    keys: ['systolic', 'diastolic'],
    read: (samples) => {
      const { systolic, diastolic } = latest(samples)
      return systolic && diastolic ? { systolic: Math.round(systolic), diastolic: Math.round(diastolic) } : {}
    },
  },
  // Only the watch's, because Health Connect does not say which floors two apps both counted.
  { type: 'flightsClimbed', keys: ['floors'], read: (samples) => ({ floors: Math.round(samples.reduce((sum, { value, sourceId }) => sum + (sourceId === settings.watch.app ? value : 0), 0)) }) },
  { type: 'respiratoryRate', keys: ['breaths'], read: (samples) => ({ breaths: round(mean(samples.map(({ value }) => value))!, 1) }) },
  { type: 'oxygenSaturation', keys: ['oxygen'], read: (samples) => ({ oxygen: round(mean(samples.map(({ value }) => value))!, 1) }) },
]
/** Calories are added up by Health Connect itself, which leaves out what two apps both counted. */
export const MEASURE_DATA: HealthDataType[] = [...READINGS.map(({ type }) => type), 'calories']

/** What Garmin's own API does not have, so it is read from here whatever was chosen. */
export const ONLY_HEALTH: HealthDataType[] = ['bloodPressure']

export async function getMeasureAccess(): Promise<HealthDataType[]> {
  if (!Capacitor.isNativePlatform() || !(await Health.isAvailable()).available) return []
  const { readAuthorized } = await Health.checkAuthorization({ read: MEASURE_DATA })
  return MEASURE_DATA.filter((type) => (readAuthorized as string[]).includes(type))
}

export interface MeasureResult {
  /** Days added or updated. */
  added: number
  /** On how many of the days checked there is each. */
  found: Partial<Record<MeasureKey, number>>
}

const midnight = (date: string) => new Date(`${date}T00:00:00`)

async function sync(types: HealthDataType[]): Promise<MeasureResult> {
  const now = new Date()
  const today = localDate(now)
  const { body } = await readLog()
  const days = Array.from({ length: settings.watch.daysToCheck }, (_, back) => addDays(today, -back))
  const first = days.at(-1)!
  /** What is known already is only read again for the last days, because it can be thousands of readings. */
  const from = (key: MeasureKey) => {
    const known = days.find((date) => body.get(date)?.[key] !== undefined)
    return known === undefined ? first : [first, addDays(known, 1 - REPEAT_DAYS)].sort().at(-1)!
  }
  const found = new Map<string, BodyDay>()
  const keep = (date: string, day: BodyDay) => {
    // None means it was not measured.
    const known = Object.entries(day).filter(([, value]) => value > 0)
    if (known.length > 0) found.set(date, { ...found.get(date), ...Object.fromEntries(known) })
  }
  for (const { type, keys, read } of READINGS) {
    if (!types.includes(type)) continue
    const { samples } = await Health.readSamples({ dataType: type, startDate: midnight(from(keys[0])).toISOString(), endDate: now.toISOString(), limit: 0, ascending: true })
    const byDay = new Map<string, HealthSample[]>()
    for (const sample of samples) {
      const date = localDate(new Date(sample.startDate))
      byDay.set(date, [...(byDay.get(date) ?? []), sample])
    }
    for (const [date, list] of byDay) if (date >= from(keys[0])) keep(date, read(list))
  }
  if (types.includes('calories')) {
    for (const date of days.filter((date) => date >= from('calories'))) {
      // Day by day, because a day is not always 24 hours.
      const end = midnight(addDays(date, 1))
      const { samples } = await Health.queryAggregated({ dataType: 'calories', startDate: midnight(date).toISOString(), endDate: (end < now ? end : now).toISOString(), bucket: 'day', aggregation: 'sum' })
      keep(date, { calories: Math.round(samples.reduce((sum, { value }) => sum + value, 0)) })
    }
  }
  const added = await saveBody(found)
  const known = (await readLog()).body
  const counted = MEASURE_KEYS.map((key) => [key, days.filter((date) => known.get(date)?.[key] !== undefined).length] as const)
  return { added, found: Object.fromEntries(counted.filter(([, count]) => count > 0)) }
}

const inTurn = createQueue()
/** Reads these kinds, which must be allowed. */
export const syncMeasures = (types: HealthDataType[]): Promise<MeasureResult> => inTurn(() => sync(types))
