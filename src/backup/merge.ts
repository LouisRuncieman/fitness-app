import { decodeLog, encodeEntries, encodeRestored, type LogEntry } from '../log/log'

/*
 * A restore puts two logs together. The file keeps every version of an entry and of a day's plan, so
 * for each of them there is a history on both sides. Only what was done by hand counts in it: the watch
 * and the app write the same things again on a new phone.
 *
 * The side that knows more of the history wins. If they went different ways, it is this phone if
 * something was done by hand here since the last restore, and the backup otherwise.
 */

type Kind = 'entry' | 'plan' | 'other'
interface History {
  kind: Kind
  /** The date of a plan. */
  id: string
  lines: string[]
  /** How many of the lines were here before the last restore was done. */
  inherited: number
}

/** What the app does by itself: a workout from the watch, or a copy of a day's plan. */
const AUTOMATIC = 'automatic'

function read(line: string): { kind: Kind; id: string; state: string; entry?: LogEntry } {
  const { entries, plans, unreadable } = decodeLog(line)
  const [entry] = entries
  if (entry) {
    // The watch's own numbers can change later, and that is not the user's doing.
    const state = entry.watch ? (entry.exercise ? JSON.stringify(entry.exercise) : AUTOMATIC) : line
    return { kind: 'entry', id: entry.id, state, entry }
  }
  const [plan] = plans
  if (plan) return { kind: 'plan', id: plan[0], state: plan[1].edited ? JSON.stringify(plan[1].edited) : AUTOMATIC }
  if (unreadable > 0) return { kind: 'other', id: line, state: line }
  const { deleted, droppedPlan } = JSON.parse(line) as { deleted?: string; droppedPlan?: string }
  if (deleted !== undefined) return { kind: 'entry', id: deleted, state: 'deleted' }
  return { kind: 'plan', id: droppedPlan!, state: AUTOMATIC }
}

const isMark = (line: string) => decodeLog(line).restored

function histories(text: string): Map<string, History> {
  const lines = text.split('\n').filter((line) => line.trim() !== '')
  const mark = lines.reduce((found, line, index) => (isMark(line) ? index : found), -1)
  const found = new Map<string, History>()
  lines.forEach((line, index) => {
    if (isMark(line)) return
    const { kind, id } = read(line)
    const history = found.get(`${kind} ${id}`) ?? { kind, id, lines: [], inherited: 0 }
    history.lines.push(line)
    if (index < mark) history.inherited++
    found.set(`${kind} ${id}`, history)
  })
  return found
}

/** What was done by hand, in order. */
function changes(lines: string[]): string[] {
  const states = lines.map((line) => read(line).state).filter((state, index, all) => state !== all[index - 1])
  return states[0] === AUTOMATIC ? states.slice(1) : states
}

const startsWith = (list: string[], start: string[]) => start.every((item, index) => item === list[index])

const isChangedHere = ({ lines, inherited }: History) => changes(lines).length > changes(lines.slice(0, inherited)).length

function isOursBetter(ours: History, theirs: History): boolean {
  const [here, there] = [changes(ours.lines), changes(theirs.lines)]
  if (here.length === there.length && startsWith(here, there)) return false
  if (startsWith(here, there)) return true
  return !startsWith(there, here) && isChangedHere(ours)
}

const last = (lines: string[]) => read(lines.at(-1)!).entry
const details = (entry: LogEntry | undefined) => Object.keys(entry?.watch ?? {}).length

/**
 * The log after a restore. Nothing in it is ever taken away, apart from versions that lost to a better
 * one. With `isFresh`, the program here was never chosen here, so the copies the app made of it since
 * then say nothing about what was planned.
 */
export function mergeLog(current: string, backup: string, isFresh: boolean): string {
  const here = histories(current)
  const there = histories(backup)
  let inherited = ''
  let own = ''
  for (const key of new Set([...there.keys(), ...here.keys()])) {
    const ours = here.get(key)
    const theirs = there.get(key)
    if (ours && (!theirs || isOursBetter(ours, theirs))) {
      if (!theirs && isFresh && ours.kind === 'plan' && ours.inherited === 0 && changes(ours.lines).length === 0) continue
      for (const line of ours.lines.slice(0, ours.inherited)) inherited += `\n${line}`
      for (const line of ours.lines.slice(ours.inherited)) own += `\n${line}`
      const [kept, other] = [last(ours.lines), theirs && last(theirs.lines)]
      if (kept && other && details(other) > details(kept)) own += encodeEntries([{ ...kept, watch: other.watch!, raw_text: other.raw_text }])
    } else {
      for (const line of theirs!.lines) inherited += `\n${line}`
      const [kept, other] = [last(theirs!.lines), ours && last(ours.lines)]
      // The watch may have had more to say by the time it was read here.
      if (kept && other && details(other) > details(kept)) inherited += encodeEntries([{ ...kept, watch: other.watch!, raw_text: other.raw_text }])
    }
  }
  return inherited + encodeRestored(new Date()) + own
}

/** Whether something was done by hand here, on an earlier day, since the last restore. */
export function isInUse(current: string, today: string): boolean {
  return [...histories(current).values()].some((history) => {
    if (!isChangedHere(history)) return false
    const { kind, id, lines } = history
    const date = kind === 'plan' ? id : lines.map((line) => read(line).entry?.date).find(Boolean)
    return date !== undefined && date < today
  })
}
