import type { Night } from '../log/log'
import settings from '../settings.json'
import type { WatchWorkout } from '../watch/workout'
import { isDate, list, object, positive, time } from './numbers'

/* What Garmin says about each workout and each night, in the app's own form. */

const kinds = settings.garmin.kinds as Record<string, string>

/** Kinds that are not listed, such as walking, are left out. */
export const workoutsFrom = (answer: unknown): WatchWorkout[] =>
  list(answer).flatMap(({ activityName, activityType, beginTimestamp, startTimeGMT, startTimeLocal, duration, distance, averageHR, maxHR }) => {
    const key = String(object(activityType).typeKey)
    const start = positive(beginTimestamp) ? new Date(beginTimestamp as number).toISOString() : time(startTimeGMT)
    const date = String(startTimeLocal).slice(0, 10)
    const seconds = positive(duration)
    // A calisthenics activity of one's own has no kind of its own, only its name.
    const kind = /calisthenic/i.test(String(activityName)) && !/run|walk|hik|yoga|cycl|bik|swim/i.test(key) ? 'calisthenics' : Object.hasOwn(kinds, key) ? kinds[key]! : undefined
    if (!kind || !start || !seconds) return []
    const [metres, heartRate, highest] = [positive(distance), positive(averageHR), positive(maxHR)]
    return { kind, source: 'garmin', start, ...(isDate(date) && { date }), seconds, ...(metres && { metres }), ...(heartRate && { heartRate }), ...(highest && { maxHeartRate: Math.round(highest) }) }
  })

export type FoundNights = Map<string, Partial<Night>>

const minutes = (seconds: unknown) => (typeof seconds === 'number' && seconds >= 0 ? Math.round(seconds / 60) : undefined)

/** Without naps, which Garmin keeps apart. */
export function nightsFrom(answer: unknown): FoundNights {
  const nights: FoundNights = new Map()
  for (const { calendarDate, sleepTimeSeconds, sleepStartTimestampGMT, sleepEndTimestampGMT, awakeSleepSeconds, deepSleepSeconds, remSleepSeconds } of list(answer)) {
    const [asleep, from, to] = [positive(sleepTimeSeconds), time(sleepStartTimestampGMT), time(sleepEndTimestampGMT)]
    if (!isDate(calendarDate) || !asleep || !from || !to) continue
    const [awake, deep, rem] = [minutes(awakeSleepSeconds), minutes(deepSleepSeconds), minutes(remSleepSeconds)]
    // An older watch does not tell the stages apart, and then all of it is light sleep.
    const hasStages = !!deep || !!rem
    nights.set(calendarDate, { source: 'garmin', asleep: Math.round(asleep / 60), from, to, ...(hasStages && { ...(awake !== undefined && { awake }), ...(deep !== undefined && { deep }), ...(rem !== undefined && { rem }) }) })
  }
  return nights
}

const one = (days: [date: unknown, value: unknown][], key: 'hrv' | 'resting'): FoundNights =>
  new Map(days.flatMap(([date, value]) => (isDate(date) && positive(value) ? [[date, { [key]: value as number }] as [string, Partial<Night>]] : [])))

export const nightHrvFrom = (answer: unknown) => one(list(object(answer).hrvSummaries).map(({ calendarDate, lastNightAvg }) => [calendarDate, lastNightAvg]), 'hrv')
export const restingFrom = (answer: unknown) => one(list(object(answer).data ?? answer).map(({ calendarDate, heartRate }) => [calendarDate, object(heartRate).restingValue]), 'resting')
