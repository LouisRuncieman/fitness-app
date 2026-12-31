import { minutesOf } from '../log/exercise'
import { exerciseOf } from '../log/history'
import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'
import { isRun } from '../watch/activity'

export interface Run {
  date: string
  km: number
  seconds: number
  /** Seconds for each kilometre. */
  pace: number
  heartRate?: number
  /** How far each heartbeat goes. It rises when the same pace gets easier. */
  metresPerBeat?: number
}

/** Shorter ones say little about pace. */
export const LEAST_KM = 0.5

export interface RunSummary {
  runs: number
  km: number
  /** Seconds for each kilometre, over all of them together. */
  pace: number
  /** Over the time of the runs that have one. */
  heartRate?: number
}

export function summaryOf(runs: Run[]): RunSummary | undefined {
  if (runs.length === 0) return undefined
  const total = (list: Run[], read: (run: Run) => number) => list.reduce((sum, run) => sum + read(run), 0)
  const km = total(runs, (run) => run.km)
  const beating = runs.filter(({ heartRate }) => heartRate)
  return {
    runs: runs.length,
    km,
    pace: total(runs, ({ seconds }) => seconds) / km,
    ...(beating.length > 0 && { heartRate: total(beating, ({ heartRate, seconds }) => heartRate! * seconds) / total(beating, ({ seconds }) => seconds) }),
  }
}

export const runDaysIn = (schedule: ProgramDay[]) => new Set(schedule.filter(({ type }) => type === 'running').map(({ date }) => date))

/** "5 km", "5k" or "800 m". */
function kmIn(text = ''): number | undefined {
  const match = /^(\d+(?:[.,]\d+)?)\s*(km?|m)$/i.exec(text.trim())
  if (!match) return undefined
  const number = Number(match[1]!.replace(',', '.'))
  return match[2]!.toLowerCase() === 'm' ? number / 1000 : number
}

/** In seconds for each km. Nobody is faster, so then the time is a pace, as in "10 km at 5:00/km", or a slip. */
export const FASTEST_PACE = 150

/**
 * `runDays` are the days with a run planned: a workout typed in as a whole has no name of its own.
 * With `isAnyTime`, also those without a time that makes sense, for when only the distance matters.
 */
export function runsIn(entries: LogEntry[], runDays: ReadonlySet<string>, isAnyTime = false): Run[] {
  // The watch knows best, so on its days a run that was typed in as well is the same one.
  const watched = new Set(entries.filter(({ watch }) => watch?.kind.startsWith('running') && (watch.metres ?? 0) >= LEAST_KM * 1000).map(({ date }) => date))
  const read = (entry: LogEntry): Run[] => {
    const { watch, date } = entry
    if (watch) {
      if (!watch.kind.startsWith('running')) return []
      return toRun(date, (watch.metres ?? 0) / 1000, watch.seconds, watch.heartRate)
    }
    const exercise = entry.summary ? entry.exercise : exerciseOf(entry)
    // Intervals have a time for each one, not for the whole.
    if (!exercise || watched.has(date) || exercise.sets || exercise.reps || !(isRun(exercise.name) || (entry.summary && runDays.has(date)))) return []
    return toRun(date, kmIn(exercise.distance) ?? 0, (minutesOf(exercise.time) ?? 0) * 60, undefined, isAnyTime)
  }
  return entries
    .flatMap((entry) => read(entry).map((run) => ({ entry, run })))
    // A whole workout typed in is the same run as an exercise typed next to it.
    .filter(({ entry, run }, _, all) => entry.watch || entry.summary || !all.some((other) => other.entry.summary && other.run.date === run.date))
    .map(({ run }) => run)
    .sort((a, b) => a.date.localeCompare(b.date))
}

function toRun(date: string, km: number, seconds: number, heartRate?: number, isAnyTime = false): Run[] {
  if (km < LEAST_KM || (!isAnyTime && seconds < km * FASTEST_PACE)) return []
  return [{ date, km, seconds, pace: seconds / km, ...(heartRate && { heartRate, metresPerBeat: (km * 1000) / ((heartRate * seconds) / 60) }) }]
}
