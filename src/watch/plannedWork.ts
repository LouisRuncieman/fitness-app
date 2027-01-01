import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'

/** Days before this were only done in full by a tick, and stay so. */
const FROM = '2027-01-01'

/** What a goal asks for in one unit, added up, with the lower end of a range. "5×2 min" is ten. */
function asked(goal: string, unit: string): number {
  let total = 0
  // A pace or a rest is not work.
  const work = goal.replace(/\d[\d:.]*\s*(?:min|km)?\s*(?:\/|per )\s*(?:km|h)\b/gi, '').replace(/\brest\s+(?:of\s+)?[\d–-]+\s*min\b|[\d–-]+\s*min\s+(?:of\s+)?rest\b/gi, '')
  const amount = new RegExp(String.raw`(?:(\d+)\s*[×x]\s*)?(\d+(?:\.\d+)?)(?:\s*[–-]\s*\d+(?:\.\d+)?)?\s*${unit}\b`, 'gi')
  for (const [, times, from] of work.matchAll(amount)) total += Number(times ?? 1) * Number(from)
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
  const metres = asked(plan.goal, 'km') * 1000 + asked(plan.goal, 'm')
  // A little short is the GPS, or stopping the watch a moment early.
  if (metres > 0) return runs.reduce((sum, run) => sum + (run.metres ?? 0), 0) >= metres * 0.98
  const minutes = asked(plan.goal, 'min')
  return minutes > 0 && runs.reduce((sum, { seconds }) => sum + seconds, 0) >= minutes * 60 - 30
}
