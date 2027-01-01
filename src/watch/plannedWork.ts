import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'

/** Days before this were only done in full by a tick, and stay so. */
const FROM = '2027-01-01'

/** The minutes a run's goal asks for, taking the lower end of a range. "5×2 min" is ten. */
function minutesAsked(goal: string): number {
  let total = 0
  for (const [, times, from] of goal.matchAll(/(?:(\d+)\s*[×x]\s*)?(\d+)(?:\s*[–-]\s*\d+)?\s*min\b/g)) total += Number(times ?? 1) * Number(from)
  return total
}

/**
 * Whether the watch shows that a run or yoga day was done as planned, as there are no exercises to log.
 * Any yoga counts. A run has to reach the distance or else the time its goal names.
 */
export function doneByWatch(plan: ProgramDay | undefined, entries: LogEntry[]): boolean {
  if (!plan || plan.date < FROM || plan.exercises.length > 0) return false
  if (plan.type === 'yoga') return entries.some(({ watch }) => watch?.kind === 'yoga')
  if (plan.type !== 'running') return false
  const runs = entries.flatMap(({ watch }) => (watch?.kind.startsWith('running') ? watch : []))
  if (runs.length === 0) return false
  const km = /(\d+(?:\.\d+)?)\s*km\b/i.exec(plan.goal)
  // A little short is the GPS, or stopping the watch a moment early.
  if (km) return runs.reduce((sum, { metres = 0 }) => sum + metres, 0) >= Number(km[1]) * 980
  const minutes = minutesAsked(plan.goal)
  return minutes > 0 && runs.reduce((sum, { seconds }) => sum + seconds, 0) >= minutes * 60 - 30
}
