import type { BodyDay } from '../log/log'

/*
 * What Garmin's answers say about each day. Only the numbers the app uses are kept. The names are
 * Garmin's own, from the documentation of its Personal API. Anything that is missing or odd is left out.
 */

type Json = Record<string, unknown>
export type Days = Map<string, BodyDay>

export const object = (value: unknown): Json => (typeof value === 'object' && value !== null ? (value as Json) : {})
export const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(object) : [])
/** Garmin uses 0 and negative numbers for "not known". */
export const positive = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined)
export const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
/** Garmin leaves out that its times are in UTC. */
export function time(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const date = new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function toDays(found: [date: unknown, day: { [key in keyof BodyDay]: BodyDay[key] | undefined }][]): Days {
  const days: Days = new Map()
  for (const [date, day] of found) {
    const known = Object.entries(day).filter(([, value]) => value !== undefined)
    if (isDate(date) && known.length > 0) days.set(date, { ...days.get(date), ...Object.fromEntries(known) })
  }
  return days
}

export const summaryDays = (answer: unknown): Days =>
  toDays(
    list(object(answer).data ?? answer).map((summary) => {
      const [battery, stress] = [object(summary.bodyBattery), object(summary.stress)]
      const now = positive(battery.latestValue)
      const at = time(object(summary.wellnessChronology).endTimestampGmt)
      return [
        summary.calendarDate,
        {
          battery: positive(battery.maxValue),
          batteryLow: positive(battery.minValue),
          ...(now !== undefined && at !== undefined && { batteryNow: now, batteryAt: at }),
          stress: positive(stress.avgLevel),
        },
      ]
    }),
  )

export const sleepDays = (answer: unknown): Days => toDays(list(answer).map((night) => [night.calendarDate, { sleepScore: positive(object(object(night.sleepScores).overall).value) }]))

export const hrvDays = (answer: unknown): Days =>
  toDays(
    list(object(answer).hrvSummaries).map(({ calendarDate, status }) => [
      calendarDate,
      { hrvStatus: typeof status === 'string' && !['NONE', 'INVALID'].includes(status) ? status.toLowerCase() : undefined },
    ]),
  )

export const fitnessDays = (answer: unknown): Days =>
  toDays(
    list(answer).map(({ generic }) => {
      const { calendarDate, vo2MaxPreciseValue, vo2MaxValue } = object(generic)
      return [calendarDate, { vo2Max: positive(vo2MaxPreciseValue) ?? positive(vo2MaxValue) }]
    }),
  )

/** Garmin's own load of all activities of each day together, also of those the app does not count. */
export function loadDays(answer: unknown): Days {
  const days: Days = new Map()
  for (const { startTimeLocal, activityTrainingLoad } of list(answer)) {
    const date = typeof startTimeLocal === 'string' ? startTimeLocal.slice(0, 10) : undefined
    const load = positive(activityTrainingLoad)
    if (isDate(date) && load !== undefined) days.set(date, { load: Math.round(((days.get(date)?.load ?? 0) + load) * 10) / 10 })
  }
  return days
}

const rounded = (value: number | undefined, digits = 0) => (value === undefined ? undefined : Math.round(value * 10 ** digits) / 10 ** digits)

/** The rest of the daily summaries. */
export const measureDays = (answer: unknown): Days =>
  toDays(
    list(object(answer).data ?? answer).map(({ calendarDate, calories, movement, respiration, pulseOx }) => [
      calendarDate,
      {
        calories: rounded(positive(object(calories).burnedActive)),
        floors: rounded(positive(object(object(movement).floorsAscended).value)),
        breaths: rounded(positive(object(respiration).avgValue), 1),
        oxygen: rounded(positive(object(pulseOx).avgValue), 1),
      },
    ]),
  )

/** The last of each day. Garmin says it is in kilograms, but its own pages get grams, so either is understood. */
export const weightDays = (answer: unknown): Days =>
  toDays(
    list(answer)
      .sort((a, b) => (positive(a.timestampGMT) ?? 0) - (positive(b.timestampGMT) ?? 0))
      .map(({ calendarDate, weight, bodyFat }) => {
        const value = positive(weight)
        return [calendarDate, { weight: rounded(value !== undefined && value > 1000 ? value / 1000 : value, 1), bodyFat: rounded(positive(bodyFat), 1) }]
      }),
  )

export const stepDays = (answer: unknown): Days => toDays(list(answer).map(({ calendarDate, totalSteps }) => [calendarDate, { steps: positive(totalSteps) }]))
