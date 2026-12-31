import { Health, type HealthDataType } from '@capgo/capacitor-health'
import { Capacitor } from '@capacitor/core'
import type { LogEntry } from '../log/log'
import { addChosen, readLog } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { createQueue } from '../queue'
import settings from '../settings.json'
import { counts } from './activity'
import { curveFrom, isComplete } from './heart'
import { newEntries, withKnownIds, workoutEntry, type WatchWorkout } from './workout'

/*
 * The watch's app writes workouts to Health Connect, Android's store for health data on the phone.
 * They are only read from there: nothing is written back or sent anywhere.
 */

// Without calories, which are not used, the plugin also leaves out the distance.
export const WORKOUT_DATA: HealthDataType[] = ['workouts', 'distance', 'heartRate', 'calories']

export type WatchAccess = 'unsupported' | 'none' | 'partial' | 'full'

const accessFrom = (granted: string[]): WatchAccess => {
  if (!granted.includes('workouts')) return 'none'
  return WORKOUT_DATA.every((type) => granted.includes(type)) ? 'full' : 'partial'
}

export async function getAccess(): Promise<WatchAccess> {
  if (!Capacitor.isNativePlatform() || !(await Health.isAvailable()).available) return 'unsupported'
  return accessFrom((await Health.checkAuthorization({ read: WORKOUT_DATA })).readAuthorized)
}

export const openHealthSettings = () => Health.openHealthConnectSettings()

export interface SyncResult {
  added: number
  /** Workouts from the watch's app in the days checked, counted or not. */
  found: number
  /** Other apps with workouts there, to explain an empty result. */
  otherApps: string[]
}

async function averageHeartRate(startDate: string, endDate: string): Promise<number | undefined> {
  try {
    const { samples } = await Health.queryAggregated({
      dataType: 'heartRate',
      startDate,
      endDate,
      // Counted from the start of the workout, so one bucket covers all of it.
      bucket: 'day',
      aggregation: 'average',
    })
    return samples[0]?.value
  } catch {
    // Better to log the workout now. A later check fills this in.
    return undefined
  }
}

/** The heart rate all through the workout. Readings of other apps are left out. */
async function heartCurve(startDate: string, endDate: string) {
  try {
    const { samples } = await Health.readSamples({ dataType: 'heartRate', startDate, endDate, limit: 0, ascending: true })
    const beats = samples.filter(({ sourceId }) => sourceId === settings.watch.app).map(({ startDate, value }) => ({ time: Date.parse(startDate), bpm: value }))
    return curveFrom(beats, Date.parse(startDate), Date.parse(endDate))
  } catch {
    return undefined
  }
}

async function sync(access: WatchAccess): Promise<SyncResult> {
  const { app, daysToCheck } = settings.watch
  const now = new Date()
  const from = new Date(`${addDays(localDate(now), 1 - daysToCheck)}T00:00:00`)
  const { workouts } = await Health.queryWorkouts({
    startDate: from.toISOString(),
    endDate: now.toISOString(),
    limit: 500,
  })
  const fromWatch = workouts.filter(({ sourceId }) => sourceId === app)
  const counted = fromWatch.filter(({ workoutType }) => Object.hasOwn(counts, workoutType))
  // Two that start together would take each other's place at every check.
  const unique = [...new Map(counted.map((workout) => [Date.parse(workout.startDate), workout])).values()]
  const { entries, seenIds } = await readLog()
  const read = unique.map(({ workoutType, startDate, duration, totalDistance }): WatchWorkout => ({
    kind: workoutType,
    start: startDate,
    seconds: duration,
    ...(totalDistance !== undefined && { metres: totalDistance }),
  }))
  // Garmin may have logged them first, under its own start.
  const bares = withKnownIds(read.map((workout) => workoutEntry(workout, counts, now)!), seenIds)
  const found: LogEntry[] = []
  for (const [index, bare] of bares.entries()) {
    const { startDate, endDate } = unique[index]!
    const workout = read[index]!
    const logged = entries.find(({ id }) => id === bare.id)?.watch
    // Deleted, so it stays away.
    if (!logged && seenIds.has(bare.id)) continue
    // Reading them all at every opening would be slow, and Android limits how often it can be done.
    // The last readings can come late, so a new workout is read again for a day.
    const isSettled = now.getTime() - Date.parse(endDate) > 24 * 3_600_000
    const isUnchanged = logged?.source === 'garmin' || (logged?.heartRate && logged.kind === bare.watch!.kind && logged.seconds === bare.watch!.seconds && logged.metres === bare.watch!.metres)
    const isKnown = isSettled && isUnchanged && logged.curve && isComplete(logged.curve)
    if (isKnown) continue
    if (access === 'full') Object.assign(workout, { heartRate: await averageHeartRate(startDate, endDate) }, await heartCurve(startDate, endDate))
    found.push(workoutEntry(workout, counts, now)!)
  }
  const added = await addChosen((contents) => newEntries(found, contents))
  const otherApps = new Set(workouts.flatMap(({ sourceId }) => (sourceId && sourceId !== app ? sourceId : [])))
  return { added, found: fromWatch.length, otherApps: [...otherApps] }
}

const inTurn = createQueue()

/** Logs new workouts from the watch. Runs one at a time, so two checks cannot log the same one. */
export const syncWorkouts = (access: WatchAccess): Promise<SyncResult> => inTurn(() => sync(access))
