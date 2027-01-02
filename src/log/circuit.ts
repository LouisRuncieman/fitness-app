import { exerciseKey, parseExercise, stepped, type Exercise } from './exercise'
import { exerciseOf } from './history'
import { editEntry, type LogEntry } from './log'

/*
 * A circuit is exercises that share an id. An exercise done the same every round is one entry, with the
 * rounds as its sets. One that differs by round has an entry for each, of one set.
 */

/** The lines of one exercise that stand together, such as 2×8 and then 3×4 heavier. */
export type Lines = LogEntry[]

/** The day's entries with every circuit in one piece, where its first exercise is. One exercise on its own is no circuit. */
export function together(entries: LogEntry[]): LogEntry[] {
  return entries.flatMap((entry) => {
    if (!entry.circuit) return entry
    const inside = entries.filter(({ circuit }) => circuit === entry.circuit)
    if (linesOf(inside).length === 1) {
      const { circuit: _, ...alone } = entry
      return alone
    }
    return inside[0] === entry ? inside : []
  })
}

export function linesOf(entries: LogEntry[]): Lines[] {
  const groups: Lines[] = []
  for (const entry of entries) {
    const before = groups.at(-1)?.[0]
    const isMore = !!entry.exercise && !!before?.exercise && before.circuit === entry.circuit && exerciseKey(before.exercise.name) === exerciseKey(entry.exercise.name)
    if (isMore) groups.at(-1)!.push(entry)
    else groups.push([entry])
  }
  return groups
}

const setsOf = (entry: LogEntry) => Number(exerciseOf(entry)?.sets) || 0
const sumOf = (lines: Lines) => lines.reduce((sum, entry) => sum + setsOf(entry), 0)
/** Lines of more than one set do not each stand for a round. The first is then the exercise, and the others are more of it. */
const isMixed = (lines: Lines) => lines.length > 1 && lines.some((entry) => setsOf(entry) > 1)
const mainOf = (lines: Lines) => (lines.some(({ extra }) => !extra) ? lines.filter(({ extra }) => !extra) : lines.slice(0, 1))
const setsIn = (lines: Lines) => sumOf(isMixed(lines) ? mainOf(lines) : lines)

/** The rounds of a circuit: as many as were done of the exercise that was done most. At least one. */
export const roundsOf = (entries: LogEntry[]) => Math.max(1, ...linesOf(entries).map(setsIn))

const withSets = (entry: LogEntry, sets: number) => editEntry(entry, { ...exerciseOf(entry)!, sets: String(sets) })
const copyOf = (entry: LogEntry, id: string): LogEntry => {
  const { original_text: _, planned: __, spoken: ___, ...rest } = entry
  return { ...rest, id, extra: true }
}

/**
 * The lines of a circuit for another number of rounds, in their order. A line that is left out is no longer
 * done. An exercise that was done fewer rounds than the circuit keeps what was logged.
 */
export function withRounds(entries: LogEntry[], rounds: number, newId: () => string): LogEntry[] {
  const before = roundsOf(entries)
  return linesOf(entries).flatMap((lines) => {
    if (lines.length === 1 || isMixed(lines)) return lines.map((entry) => (!exerciseOf(entry)?.sets || (mainOf(lines).includes(entry) && setsOf(entry) === before) ? withSets(entry, rounds) : entry))
    if (setsIn(lines) !== before) return lines
    const last = lines.at(-1)!
    if (rounds > before) return [...lines, withSets(copyOf(last, newId()), rounds - before)]
    return setsOf(last) > before - rounds ? [...lines.slice(0, -1), withSets(last, setsOf(last) - (before - rounds))] : lines.slice(0, -1)
  })
}

/** One line for each round it was done, to be given numbers of their own. */
export const byRound = (entry: LogEntry, rounds: number, newId: () => string): Lines =>
  Array.from({ length: setsOf(entry) || rounds }, (_, index) => withSets(index === 0 ? entry : copyOf(entry, newId()), 1))

/** One line again, for rounds that were all the same. Undefined if they were not. */
export function asOne(lines: Lines): LogEntry | undefined {
  const [first, ...others] = lines
  return others.every((entry) => entry.raw_text === first!.raw_text) ? withSets(first!, sumOf(lines)) : undefined
}

/** Three rows of 500 m are three sets, also where none says so. */
const counted = (lines: Lines): Lines => (lines.length > 1 ? lines.map((entry) => (exerciseOf(entry)?.sets ? entry : withSets(entry, 1))) : lines)

/** An exercise and the circuit it stands in, if any. */
export interface Place {
  lines: Lines
  circuit?: string
}

/**
 * The entries as they stand in these places. In a circuit, one without sets gets its rounds. Sets that were
 * logged stay as they were.
 */
export function inPlaces(places: Place[]): LogEntry[] {
  const roundsIn = (circuit: string) => {
    const inside = places.filter((place) => place.circuit === circuit).flatMap(({ lines }) => counted(lines))
    const before = inside.filter((entry) => entry.circuit === circuit)
    return roundsOf(before.length > 0 ? before : inside)
  }
  return places.flatMap(({ lines, circuit }) =>
    (circuit ? counted(lines) : lines).map((entry) => {
      if (entry.circuit === circuit) return entry
      const { circuit: _, ...rest } = entry
      return circuit ? { ...(exerciseOf(entry)?.sets ? rest : withSets(rest, roundsIn(circuit))), circuit } : rest
    }),
  )
}

/** The line that stands for the plan once this one is deleted: the next round of the same exercise. Other sets are not what was planned. */
export function heirOf(entry: LogEntry, all: LogEntry[]): LogEntry | undefined {
  const others = linesOf(all).find((lines) => lines.some(({ id }) => id === entry.id))?.filter(({ id }) => id !== entry.id) ?? []
  // Rounds stay rounds when their circuit has ended, where the plan had more than one set.
  const wasRound = entry.circuit || Number(parseExercise(entry.planned ?? '').sets ?? 1) > 1
  const isRound = !!wasRound && [entry, ...others].every((line) => setsOf(line) === 1)
  if (!isRound || entry.extra || !others[0] || others.some(({ extra }) => !extra)) return undefined
  const { extra: _, ...next } = others[0]
  return { ...next, ...(entry.planned && { planned: entry.planned }) }
}

/** A tap on − or +, or what was typed in its place. */
export type RpeChange = { by: 1 | -1 } | { to: string }
/** What one tap makes of an RPE. Empty starts at 1, one less than 1 is empty again, and there is no more than 10. From a half it goes to the next whole one. */
function nextRpe(rpe: number | undefined, by: 1 | -1): number | undefined {
  if (rpe === undefined) return by > 0 ? 1 : undefined
  const next = by < 0 ? Math.ceil(rpe) + by : Math.floor(rpe) + by
  return next < 1 ? undefined : Math.min(10, next)
}
/** One that was typed. Empty takes it away, and what is no number changes nothing. */
function typedRpe(text: string): number | undefined | null {
  if (!text.trim()) return undefined
  const rpe = Number(text.replace(',', '.'))
  return rpe > 0 ? Math.min(10, Math.max(1, rpe)) : null
}

/** What one tap makes of a number. There is no less than one set or rep, and a weight can go altogether. */
export function nextValue(key: 'sets' | 'reps' | 'weight', value: string | undefined, by: number): string | undefined {
  const next = stepped(value, undefined, by)
  return next ?? (key === 'weight' && by < 0 && stepped(value, undefined, 0) ? '' : undefined)
}

/** The exercise after one tap on a − or + of it. Undefined if there is no such step. */
export function withStep(exercise: Exercise, key: 'sets' | 'reps' | 'weight', by: number): Exercise | undefined {
  const next = nextValue(key, key === 'sets' ? setsShown(exercise) : exercise[key], by)
  return next === undefined ? undefined : { ...exercise, [key]: next }
}
/** The exercise with its RPE changed. Undefined if what was typed is none. */
export function withRpe(exercise: Exercise, change: RpeChange): Exercise | undefined {
  const before = parseFloat(exercise.rpe?.replace(',', '.') ?? '')
  const next = 'by' in change ? nextRpe(Number.isNaN(before) ? undefined : before, change.by) : typedRpe(change.to)
  return next === null ? undefined : { ...exercise, rpe: next === undefined ? '' : String(next) }
}
/** One more set of it, to be given other numbers. */
export const oneMore = ({ rpe: _, notes: __, ...numbers }: Exercise): Exercise => ({ ...numbers, ...(numbers.sets && { sets: '1' }) })

/** Numbers without sets are one set. Only a name says nothing of how much. */
export const setsShown = ({ sets, reps, weight, time, distance, calories }: Exercise) => sets ?? (reps || weight || time || distance || calories ? '1' : undefined)
