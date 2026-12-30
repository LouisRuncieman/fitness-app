import { Health, type HealthDataType } from '@capgo/capacitor-health'
import { Capacitor } from '@capacitor/core'
import type { LogEntry } from '../log/log'
import { addChosen } from '../log/storage'
import { addDays, localDate } from '../program/program'
import settings from '../settings.json'
import { counts } from './activity'
import { newEntries, workoutEntry, type WatchWorkout } from './workout'

/*
 * The watch's app writes workouts to Health Connect, Android's store for health data on the phone.
 * They are only read from there: nothing is written back or sent anywhere.
 */

// Without calories, which are not used, the plugin also leaves out the distance.
const READ: HealthDataType[] = ['workouts', 'distance', 'heartRate', 'calories']

export type WatchAccess = 'unsupported' | 'none' | 'partial' | 'full'

const accessFrom = (granted: string[]): WatchAccess => {
  if (!granted.includes('workouts')) return 'none'
  return READ.every((type) => granted.includes(type)) ? 'full' : 'partial'
}

export async function getAccess(): Promise<WatchAccess> {
  if (!Capacitor.isNativePlatform() || !(await Health.isAvailable()).available) return 'unsupported'
  return accessFrom((await Health.checkAuthorization({ read: READ })).readAuthorized)
}

/** Android stops showing its question after two refusals, so the settings page is the fallback. */
export async function requestAccess(): Promise<WatchAccess> {
  return accessFrom((await Health.requestAuthorization({ read: READ })).readAuthorized)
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
  const found: LogEntry[] = []
  for (const { workoutType, startDate, endDate, duration, totalDistance } of fromWatch) {
    if (!Object.hasOwn(counts, workoutType)) continue
    const workout: WatchWorkout = { kind: workoutType, start: startDate, seconds: duration }
    if (totalDistance !== undefined) workout.metres = totalDistance
    if (access === 'full') workout.heartRate = await averageHeartRate(startDate, endDate)
    const entry = workoutEntry(workout, counts, now)
    if (entry) found.push(entry)
  }
  const added = await addChosen((contents) => newEntries(found, contents))
  const otherApps = new Set(workouts.flatMap(({ sourceId }) => (sourceId && sourceId !== app ? sourceId : [])))
  return { added, found: fromWatch.length, otherApps: [...otherApps] }
}

let queue: Promise<unknown> = Promise.resolve()

/** Logs new workouts from the watch. Runs one at a time, so two checks cannot log the same one. */
export function syncWorkouts(access: WatchAccess): Promise<SyncResult> {
  const result = queue.then(() => sync(access))
  queue = result.catch(() => undefined)
  return result
}
