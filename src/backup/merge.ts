import { renamed } from '../log/rename'
import { isOld } from '../log/oldLogs'
import { asStored } from '../log/units'
import { listsApart, setsApart, wholeId } from '../log/sets'
import { exerciseKey, type Exercise } from '../log/exercise'
import { decodeLog, encodeDeletion, encodeEntries, encodeOrder, encodeRestored, type LogEntry } from '../log/log'

/*
 * A restore puts two logs together. The file keeps every version of an entry and of a day's plan, so
 * for each of them there is a history on both sides. Only what was done by hand counts in it: the watch
 * and the app write the same things again on a new phone.
 *
 * The side that knows more of the history wins. If they went different ways, it is this phone if
 * something was done by hand here since the last restore, and the backup otherwise.
 */

type Kind = 'entry' | 'plan' | 'effort' | 'order' | 'skipped' | 'night' | 'body' | 'other'
interface History {
  kind: Kind
  /** The date, for anything but an entry. */
  id: string
  lines: string[]
  /** How many of the lines were here before the last restore was done. */
  inherited: number
}

/** What the app does by itself: a workout, a night or a day's numbers from the watch, or a copy of a day's plan. */
const AUTOMATIC = 'automatic'

/**
 * An entry apart from how its exercise's name and distance are written. The app rewrites old ones by itself, and that
 * must not undo a deletion or a correction from a backup.
 */
function unnamed({ raw_text: _, original_text: __, ...entry }: LogEntry, exercise: Exercise): string {
  const kept = asStored(exercise)
  return JSON.stringify({ ...entry, exercise: { ...kept, name: exerciseKey(kept.name) } })
}

/** One of only words is written with fields by the app, when it knows the exercise. */
function typedState(entry: LogEntry, line: string): string {
  const next = entry.exercise ? entry : (renamed([entry])[0] ?? entry)
  // A list of reps and the first of its lines are the same thing: the app takes it apart by itself.
  return next.exercise ? unnamed(next, setsApart(next.exercise)[0]!) : line
}

function read(line: string): { kind: Kind; id: string; state: string; entry?: LogEntry } {
  const { entries, plans, unreadable } = decodeLog(line)
  const [entry] = entries
  if (entry) {
    // The watch's own numbers can change later, and that is not the user's doing.
    const state = entry.watch ? (entry.exercise ? JSON.stringify(entry.exercise) : AUTOMATIC) : typedState(entry, line)
    return { kind: 'entry', id: entry.id, state, entry }
  }
  const [plan] = plans
  if (plan) return { kind: 'plan', id: plan[0], state: plan[1].edited ? JSON.stringify(plan[1].edited) : AUTOMATIC }
  if (unreadable > 0) return { kind: 'other', id: line, state: line }
  const { deleted, droppedPlan, effort, order, skipped, night, body } = JSON.parse(line) as { skipped?: string; deleted?: string; droppedPlan?: string; effort?: string; order?: string; night?: string; body?: string }
  if (effort !== undefined) return { kind: 'effort', id: effort, state: line }
  if (night !== undefined) return { kind: 'night', id: night, state: AUTOMATIC }
  if (body !== undefined) return { kind: 'body', id: body, state: AUTOMATIC }
  if (order !== undefined) return { kind: 'order', id: order, state: line }
  if (skipped !== undefined) return { kind: 'skipped', id: skipped, state: line }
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

/** Both sides added something to the same workout of the watch, such as an RPE here and notes there. */
function withNotes(kept: LogEntry | undefined, ours: History | undefined, theirs: History | undefined): LogEntry | undefined {
  if (!kept?.watch || !kept.exercise || !ours || !theirs) return kept
  const [here, there] = [changes(ours.lines), changes(theirs.lines)]
  if (startsWith(here, there) || startsWith(there, here)) return kept
  const all = [last(ours.lines)?.exercise, last(theirs.lines)?.exercise]
  return { ...kept, exercise: { ...all[0], ...all[1], ...kept.exercise } }
}

const last = (lines: string[]) => (lines.length > 0 ? read(lines.at(-1)!).entry : undefined)

/** The watch can correct a workout later, so the numbers come from the fuller or else the later reading. */
function betterNumbers(kept: LogEntry, other: LogEntry): LogEntry {
  if (!kept.watch || !other.watch || JSON.stringify(kept.watch) === JSON.stringify(other.watch)) return kept
  const more = Object.keys(other.watch).length - Object.keys(kept.watch).length
  if (more < 0 || (more === 0 && other.logged_at <= kept.logged_at)) return kept
  return { ...kept, watch: other.watch, raw_text: other.raw_text, logged_at: other.logged_at }
}

/** A new version of the winning entry, if the other side has something to add to it. */
function completed(winner: History, ours: History | undefined, theirs: History | undefined): string {
  const kept = last(winner.lines)
  const other = last((winner === ours ? theirs : ours)?.lines ?? [])
  if (!kept || !other) return ''
  const entry = betterNumbers(withNotes(kept, ours, theirs)!, other)
  return JSON.stringify(entry) === JSON.stringify(kept) ? '' : encodeEntries([entry])
}

/** With its lists of reps taken apart, as both sides have to be to be compared. */
function apart(text: string): string {
  const { entries, seenIds } = decodeLog(text)
  const change = listsApart(entries, seenIds)
  return text + encodeEntries(change.entries) + change.orders.map(([date, ids]) => encodeOrder(date, ids)).join('')
}

/**
 * Whether this is a later line of a list that the other side does not have, because there the whole line was deleted
 * or corrected before it could be taken apart. That wins, so the line goes with it.
 */
function isLeftOver(id: string, own: Map<string, History>, other: Map<string, History>): boolean {
  const whole = wholeId(id)
  const part = own.get(`entry ${id}`)!
  if (!whole || changes(part.lines).length !== 1) return false
  const [ours, theirs] = [own.get(`entry ${whole}`), other.get(`entry ${whole}`)]
  if (!ours || !theirs || !ours.lines.some((line) => setsApart(read(line).entry?.exercise ?? { name: '' }).length > 1)) return false
  const [here, there] = [changes(ours.lines), changes(theirs.lines)]
  return there.at(-1) !== here.at(-1) && isOursBetter(theirs, ours)
}

/**
 * The log after a restore. Nothing in it is ever taken away, apart from versions that lost to a better
 * one. Plans the app copied since then for days before `planned` say nothing about what was planned.
 */
export function mergeLog(current: string, backup: string, planned: string): string {
  const here = histories(apart(current))
  const there = histories(apart(backup))
  let inherited = ''
  let own = ''
  for (const key of new Set([...there.keys(), ...here.keys()])) {
    const ours = here.get(key)
    const theirs = there.get(key)
    if ((ours?.kind === 'night' || ours?.kind === 'body') && theirs) {
      // Readings, not choices, so both are kept. What this phone knows comes last, unless the backup knew it already.
      const isKnown = ours.lines.every((line) => theirs.lines.includes(line))
      for (const line of isKnown ? theirs.lines : [...theirs.lines.filter((line) => !ours.lines.includes(line)), ...ours.lines]) inherited += `\n${line}`
      continue
    }
    if (ours && (!theirs || isOursBetter(ours, theirs))) {
      if (!theirs && ours.kind === 'plan' && ours.id < planned && ours.inherited === 0 && changes(ours.lines).length === 0) continue
      for (const line of ours.lines.slice(0, ours.inherited)) inherited += `\n${line}`
      for (const line of ours.lines.slice(ours.inherited)) own += `\n${line}`
      own += completed(ours, ours, theirs)
    } else {
      for (const line of theirs!.lines) inherited += `\n${line}`
      inherited += completed(theirs!, ours, theirs)
    }
    if (ours?.kind === 'entry' && !theirs && isLeftOver(ours.id, here, there)) own += encodeDeletion(ours.id)
    if (theirs?.kind === 'entry' && !ours && isLeftOver(theirs.id, there, here)) inherited += encodeDeletion(theirs.id)
  }
  return inherited + encodeRestored(new Date()) + own
}

/** The first day something was logged by hand here since the last restore. What is added to a workout from the watch, or an RPE, does not count. */
export function inUseSince(current: string): string | undefined {
  return [...histories(current).values()]
    .filter(isChangedHere)
    .flatMap(({ kind, id, lines }) => {
      if (kind === 'plan') return id
      const entry = lines.map((line) => read(line).entry).find(Boolean)
      // Workouts from before the app say nothing about when it was first used.
      return entry && !entry.watch && !isOld(entry) ? entry.date : []
    })
    .sort()[0]
}

/** Adds what was logged after the merge. What the app did by itself was done without knowing the backup. */
export function addLater(log: string, later: string): string {
  const known = histories(log)
  const lines = later.split('\n').filter((line) => {
    if (line.trim() === '' || isMark(line)) return false
    const { kind, id, state } = read(line)
    return state !== AUTOMATIC || kind === 'night' || kind === 'body' || !known.has(`${kind} ${id}`)
  })
  return log + lines.map((line) => `\n${line}`).join('')
}
