import type { HeartCurve, LogEntry } from '../log/log'
import settings from '../settings.json'
import { zoneSeconds } from '../watch/heart'

export interface HeartWorkout {
  date: string
  kind: string
  highest: number
  curve: HeartCurve
}

/** Every workout with its heart rate, oldest first. */
export const heartWorkouts = (entries: LogEntry[]): HeartWorkout[] =>
  entries
    .flatMap(({ date, watch }) => (watch?.curve ? [{ date, kind: watch.kind, highest: watch.maxHeartRate ?? 0, curve: watch.curve }] : []))
    .sort((a, b) => a.date.localeCompare(b.date))

export const zoneTotals = (workouts: HeartWorkout[], max: number): number[] =>
  workouts.map(({ curve }) => zoneSeconds(curve, max)).reduce((total, seconds) => total.map((value, zone) => value + seconds[zone]!), [0, 0, 0, 0, 0])

/** Minutes in each zone times its number (Edwards 1993), so a minute all out counts five times. */
export const heartLoad = (workouts: HeartWorkout[], max: number): number =>
  zoneTotals(workouts, max).reduce((total, seconds, zone) => total + (seconds / 60) * (zone + 1), 0)

/** Brisk minutes, with hard ones counted twice, as the WHO and Garmin do. */
export function intensityMinutes(workouts: HeartWorkout[], max: number): number {
  const [brisk, hard] = [settings.heartRate.brisk, settings.heartRate.hard].map((percent) => (max * percent) / 100)
  const points = workouts.flatMap(({ curve }) => curve.bpm.map((bpm) => (bpm === null || bpm < brisk! ? 0 : bpm < hard! ? curve.every : curve.every * 2)))
  return points.reduce((total, seconds) => total + seconds, 0) / 60
}
