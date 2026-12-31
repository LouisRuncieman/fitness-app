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
const LEAST_KM = 0.5

export const runDaysIn = (schedule: ProgramDay[]) => new Set(schedule.filter(({ type }) => type === 'running').map(({ date }) => date))

/** "5 km", "5k" or "800 m". */
function kmIn(text = ''): number | undefined {
  const match = /^(\d+(?:[.,]\d+)?)\s*(km?|m)$/i.exec(text.trim())
  if (!match) return undefined
  const number = Number(match[1]!.replace(',', '.'))
  return match[2]!.toLowerCase() === 'm' ? number / 1000 : number
}

/** `runDays` are the days with a run planned: a workout typed in as a whole has no name of its own. */
export function runsIn(entries: LogEntry[], runDays: ReadonlySet<string>): Run[] {
  // The watch knows best, so on its days a run that was typed in as well is the same one.
  const watched = new Set(entries.filter(({ watch }) => watch?.kind.startsWith('running') && (watch.metres ?? 0) >= LEAST_KM * 1000).map(({ date }) => date))
  return entries
    .flatMap((entry): Run[] => {
      const { watch, date } = entry
      if (watch) {
        if (!watch.kind.startsWith('running')) return []
        return toRun(date, (watch.metres ?? 0) / 1000, watch.seconds, watch.heartRate)
      }
      const exercise = entry.summary ? entry.exercise : exerciseOf(entry)
      // Intervals have a time for each one, not for the whole.
      if (!exercise || watched.has(date) || exercise.sets || exercise.reps || !(isRun(exercise.name) || (entry.summary && runDays.has(date)))) return []
      return toRun(date, kmIn(exercise.distance) ?? 0, (minutesOf(exercise.time) ?? 0) * 60)
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

function toRun(date: string, km: number, seconds: number, heartRate?: number): Run[] {
  if (km < LEAST_KM || seconds <= 0) return []
  return [{ date, km, seconds, pace: seconds / km, ...(heartRate && { heartRate, metresPerBeat: (km * 1000) / ((heartRate * seconds) / 60) }) }]
}
