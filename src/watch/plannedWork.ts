import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'
import settings from '../settings.json'

/** Days before this were only done in full by a tick, and stay so. */
const FROM = '2027-01-01'

const MINUTES = '(?:min|mins|minutes?)'
/** One way of writing it: 1500 m, 20 min for 20’, no seconds, and a heart rate that is no hours. */
const PLAIN: [RegExp, string][] = [
  [/(\d),(?=\d{3}\b)/g, '$1'],
  [/\bHR\b/g, 'heart rate'],
  [/(\d),(?=\d{1,2}(?!\d))/g, '$1.'],
  [/(?:\d+['’]\d*\s*(?:["”]|['’]{2})?\s*[–-]\s*)?\d+['’](?:\d*\s*(?:["”]|['’]{2})?\s*(?:\/|per )\s*km\b|\d+\s*(?:["”]|['’]{2})?\s*pace\b)/gi, ''],
  [/(?:\d+\s*[×x]\s*)?\d+\s*(?:["”]|['’]{2})/gi, ''],
  [/(\d)\s*['’](?!\d)/g, '$1 min'],
]
/** A pace, a rest and a time to beat are not work to be done. */
const NOT_WORK = [
  /\d[\d:.]*\s*(?:min|km)?(?:\s*[–-]\s*\d[\d:.]*\s*(?:min|km)?)?\s*(?:\/|per )\s*(?:km|h)\b/gi,
  new RegExp(String.raw`\brest\s+(?:of\s+)?[\d–-]+\s*${MINUTES}\b|[\d–-]+\s*${MINUTES}\s+(?:of\s+)?rest\b`, 'gi'),
  new RegExp(String.raw`\b(?:in|under|sub|within)[\s-]+[\d–-]+\s*${MINUTES}\b`, 'gi'),
]

/** What a goal asks for in one unit, added up, with the lower end of a range. "5×2 min" is ten. */
function asked(goal: string, unit: string): number {
  const plain = PLAIN.reduce((text, [pattern, by]) => text.replace(pattern, by), goal)
  const work = NOT_WORK.reduce((text, pattern) => text.replace(pattern, ''), plain)
  const amount = new RegExp(String.raw`(?:(\d+)\s*[×x]\s*)?(\d+(?:\.\d+)?)(?:\s*(?:${unit})?\s*(?:[–-]|to)\s*\d+(?:\.\d+)?)?[\s-]*${unit}\b`, 'gi')
  return [...work.matchAll(amount)].reduce((total, [, times, from]) => total + Number(times ?? 1) * Number(from), 0)
}

const minutesIn = (goal: string) => asked(goal, MINUTES) + asked(goal, '(?:h|hrs?|hours?)') * 60

/**
 * Whether the watch shows that a run or yoga day was done as planned, as there are no exercises to log.
 * Yoga has to last as long as planned, and never less than the minimum. A run has to reach the distance and the time its goal names.
 */
export function doneByWatch(plan: ProgramDay | undefined, entries: LogEntry[]): boolean {
  if (!plan || plan.date < FROM || plan.exercises.length > 0) return false
  if (plan.type === 'yoga') {
    const seconds = entries.reduce((sum, { watch }) => sum + (watch?.kind === 'yoga' ? watch.seconds : 0), 0)
    const minutes = minutesIn(plan.goal)
    // A number that could not be read may well be the time, so that is left to the tick.
    if (minutes === 0 && /\d/.test(plan.goal)) return false
    return seconds >= Math.max(minutes * 60 - 30, settings.minimumMinutes * 60)
  }
  if (plan.type !== 'running') return false
  const runs = entries.flatMap(({ watch }) => (watch?.kind.startsWith('running') ? watch : []))
  if (runs.length === 0) return false
  const metres = asked(plan.goal, 'km') * 1000 + asked(plan.goal, 'm')
  const minutes = minutesIn(plan.goal)
  // A little short is the GPS, or stopping the watch a moment early.
  const isFar = runs.reduce((sum, run) => sum + (run.metres ?? 0), 0) >= metres * 0.98
  const isLong = runs.reduce((sum, { seconds }) => sum + seconds, 0) >= minutes * 60 - 30
  return metres + minutes > 0 && isFar && isLong
}
