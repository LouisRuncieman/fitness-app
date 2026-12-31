import { parseBpm } from '../profile/profile'
import type { HeartCurve, LogEntry } from '../log/log'
import settings from '../settings.json'

export interface Beat {
  /** Milliseconds. */
  time: number
  bpm: number
}

/** Enough for a chart, and small enough to keep in the log for years. */
const MOST_POINTS = 120
const SHORTEST_STEP = 15
/** Between readings further apart than this, there is no telling. In seconds. */
const LONGEST_GAP = 180

const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length

/** One value for each few seconds of a workout, and the highest reading. Undefined without readings. */
export function curveFrom(readings: Beat[], start: number, end: number): { maxHeartRate: number; curve: HeartCurve } | undefined {
  // Outside these, the watch lost contact with the skin.
  const beats = readings.filter(({ time, bpm }) => time >= start && time <= end && bpm >= 30 && bpm <= 230).sort((a, b) => a.time - b.time)
  const seconds = (end - start) / 1000
  if (beats.length === 0 || seconds <= 0) return undefined
  const every = Math.max(1, Math.ceil(seconds / MOST_POINTS / SHORTEST_STEP)) * SHORTEST_STEP
  const steps: number[][] = Array.from({ length: Math.ceil(seconds / every) }, () => [])
  for (const { time, bpm } of beats) steps[Math.min(steps.length - 1, Math.floor((time - start) / 1000 / every))]!.push(bpm)

  let next = 0
  const bpm = steps.map((step, index) => {
    if (step.length > 0) return Math.round(mean(step))
    // Watches can save only one reading a minute, so the steps in between are filled in.
    const middle = start + (index + 0.5) * every * 1000
    while (next < beats.length && beats[next]!.time <= middle) next++
    const [before, after] = [beats[next - 1], beats[next]]
    const gap = ((after?.time ?? end) - (before?.time ?? start)) / 1000
    if (gap > LONGEST_GAP) return null
    if (!before || !after) return (before ?? after)!.bpm
    return Math.round(before.bpm + ((after.bpm - before.bpm) * (middle - before.time)) / (after.time - before.time))
  })
  return { maxHeartRate: Math.round(Math.max(...beats.map((beat) => beat.bpm))), curve: { every, bpm } }
}

/** Whether there is nothing left to wait for. The readings can arrive later than the workout. */
export const isComplete = ({ bpm }: HeartCurve) => bpm.filter((value) => value !== null).length >= bpm.length * 0.9

export interface MaxHeartRate {
  bpm: number
  /** From the profile. Otherwise it is only the highest seen so far, which can be too low. */
  isTyped: boolean
}

export function maxHeartRate(typed: string, entries: LogEntry[]): MaxHeartRate | undefined {
  const bpm = parseBpm(typed)
  if (bpm) return { bpm, isTyped: true }
  const seen = entries.flatMap(({ watch }) => watch?.maxHeartRate ?? [])
  return seen.length > 0 ? { bpm: Math.max(...seen), isTyped: false } : undefined
}

/** Where zones 2 to 5 start, in beats a minute. */
export const zoneStarts = (max: number) => settings.heartRate.zones.map((percent) => Math.round((max * percent) / 100))

/** Seconds in each of the five zones. */
export function zoneSeconds({ every, bpm }: HeartCurve, max: number): number[] {
  const starts = zoneStarts(max)
  const seconds = [0, ...starts.map(() => 0)]
  for (const value of bpm) if (value !== null) seconds[starts.filter((start) => value >= start).length]! += every
  return seconds
}

/** Easiest first. */
export const ZONE_NAMES = ['Very easy', 'Easy', 'Steady', 'Hard', 'All out']
export const zoneColor = (index: number) => `color-mix(in srgb, var(--accent) ${40 + index * 15}%, var(--card))`
