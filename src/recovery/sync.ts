import { Health, type HealthDataType, type HealthSample } from '@capgo/capacitor-health'
import { Capacitor } from '@capacitor/core'
import type { Night } from '../log/log'
import { readLog, saveNights } from '../log/storage'
import { addDays, localDate } from '../program/program'
import settings from '../settings.json'
import { nightFrom, type Beat, type Sleep } from './night'

/*
 * Sleep and heart rate at night, from the watch's app through Health Connect. Asked for apart from the
 * workouts, so those keep working without it. Kept in the log, because Android only gives a new app the
 * last 30 days.
 */

const READ: HealthDataType[] = ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability']

/** What may be read. Nothing works without sleep, because the rest belongs to a night. */
export type RecoveryAccess = 'unsupported' | HealthDataType[]

const accessFrom = (granted: string[]): RecoveryAccess => READ.filter((type) => granted.includes(type))

export async function getRecoveryAccess(): Promise<RecoveryAccess> {
  if (!Capacitor.isNativePlatform() || !(await Health.isAvailable()).available) return 'unsupported'
  return accessFrom((await Health.checkAuthorization({ read: READ })).readAuthorized)
}

export async function requestRecoveryAccess(): Promise<RecoveryAccess> {
  return accessFrom((await Health.requestAuthorization({ read: READ })).readAuthorized)
}

export interface RecoveryResult {
  /** Nights added or updated. */
  added: number
  /** How many of the days checked have each, to show what the watch's app really shares. */
  nights: number
  pulse: number
  resting: number
  hrv: number
  /** Why something other than sleep could not be read. */
  problem?: string
}

async function read(dataType: HealthDataType, from: Date, to: Date): Promise<HealthSample[]> {
  const { samples } = await Health.readSamples({ dataType, startDate: from.toISOString(), endDate: to.toISOString(), limit: 0, ascending: true })
  return samples.filter(({ sourceId }) => sourceId === settings.watch.app)
}

const toSleep = ({ startDate, endDate, stages = [] }: HealthSample): Sleep => ({
  from: Date.parse(startDate),
  to: Date.parse(endDate),
  stages: stages.map(({ startDate, endDate, stage }) => ({ from: Date.parse(startDate), to: Date.parse(endDate), stage })),
})

// Not Map.groupBy, which older versions of Android's web view do not have.
function groupBy<T>(list: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of list) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])
  return groups
}

const average = (samples: HealthSample[]) => (samples.length > 0 ? Math.round((samples.reduce((sum, { value }) => sum + value, 0) / samples.length) * 10) / 10 : undefined)

const HOUR = 3_600_000

async function sync(granted: HealthDataType[]): Promise<RecoveryResult> {
  const now = new Date()
  const first = addDays(localDate(now), 1 - settings.watch.daysToCheck)
  // From earlier, or the first night would be cut, and more so after a flight.
  const from = new Date(`${addDays(first, -2)}T00:00:00`)
  let problem: string | undefined
  /** Undefined if it could not be read now. The sleep is still worth keeping. */
  const readRest = async (dataType: HealthDataType, from: Date, to: Date) => {
    if (!granted.includes(dataType)) return undefined
    try {
      return await read(dataType, from, to)
    } catch (cause) {
      problem = cause instanceof Error ? cause.message : String(cause)
      return undefined
    }
  }
  const sleeps = (await read('sleep', from, now)).map(toSleep)
  const resting = (await readRest('restingHeartRate', from, now)) ?? []
  const hrv = (await readRest('heartRateVariability', from, now)) ?? []
  const { nights: known } = await readLog()

  // A night keeps the date it was first saved under, because in another time zone it would get another one.
  // At least half of it, or a doze before midnight would pull the whole night after it into the wrong day.
  const isPartOf = (sleep: Sleep, night: Night) =>
    Math.min(Date.parse(night.to), sleep.to) - Math.max(Date.parse(night.from), sleep.from) >= (sleep.to - sleep.from) / 2
  const dateOf = (sleep: Sleep) => [...known].find(([, night]) => isPartOf(sleep, night))?.[0] ?? localDate(new Date(sleep.to))
  const found = new Map<string, Night>()
  for (const [date, list] of groupBy(sleeps, dateOf)) {
    if (date < first) continue
    const bare = nightFrom(list, [])
    const [start, end] = [Date.parse(bare.from), Date.parse(bare.to)]
    const isOld = now.getTime() - end > 24 * HOUR
    const old = known.get(date)
    const night: Night = { ...bare, settled: false }
    // Reading every heartbeat of two weeks at each opening would be slow.
    if (old?.settled && old.from === bare.from && old.to === bare.to) night.settled = true
    else {
      // From earlier, because one long record can start before the night does.
      const beats = await readRest('heartRate', new Date(start - 6 * HOUR), new Date(end))
      const { pulse } = nightFrom(list, (beats ?? []).map(({ startDate, value }): Beat => ({ time: Date.parse(startDate), bpm: value })))
      if (pulse !== undefined) {
        night.pulse = pulse
        // The watch can send the rest of the night later, so only once nothing changes any more.
        night.settled = isOld && old?.pulse === pulse
      }
    }
    const day = localDate(new Date(end))
    const atRest = isOld && old?.resting !== undefined ? old.resting : average(resting.filter(({ startDate }) => localDate(new Date(startDate)) === day))
    if (atRest !== undefined) night.resting = atRest
    const variability = average(hrv.filter(({ startDate }) => Date.parse(startDate) >= start && Date.parse(startDate) <= end + HOUR))
    if (variability !== undefined) night.hrv = variability
    found.set(date, night)
  }
  const added = await saveNights(found)
  const { nights } = await readLog()
  const count = (key: keyof Night) => [...found.keys()].filter((date) => nights.get(date)?.[key] !== undefined).length
  return { added, nights: found.size, pulse: count('pulse'), resting: count('resting'), hrv: count('hrv'), ...(problem !== undefined && { problem }) }
}

let queue: Promise<unknown> = Promise.resolve()

/** One at a time, like the workouts. */
export function syncRecovery(granted: HealthDataType[]): Promise<RecoveryResult> {
  const result = queue.then(() => sync(granted))
  queue = result.catch(() => undefined)
  return result
}
