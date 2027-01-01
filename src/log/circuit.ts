import { exerciseKey, stepped } from './exercise'
import { exerciseOf } from './history'
import { editEntry, type LogEntry } from './log'

/*
 * A circuit is exercises that share an id. An exercise done the same every round is one entry, with the
 * rounds as its sets. One that differs by round has an entry for each, of one set.
 */

/** The lines of one exercise that stand together, such as 2×8 and then 3×4 heavier. */
export type Lines = LogEntry[]

/** The day's entries with every circuit in one piece, where its first exercise is. */
export function together(entries: LogEntry[]): LogEntry[] {
  return entries.flatMap((entry, index) => {
    if (!entry.circuit) return entry
    const isFirst = entries.findIndex(({ circuit }) => circuit === entry.circuit) === index
    return isFirst ? entries.filter(({ circuit }) => circuit === entry.circuit) : []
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
/** Before a line could stand for one round, more lines of an exercise repeated its rounds. */
const isOld = (lines: Lines) => lines.some((entry) => entry.extra && setsOf(entry) > 1)
const setsIn = (lines: Lines) => sumOf(isOld(lines) ? lines.filter(({ extra }) => !extra) : lines)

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
    if (lines.length === 1 || isOld(lines)) return lines.map((entry) => (!exerciseOf(entry)?.sets || (!entry.extra && setsOf(entry) === before) ? withSets(entry, rounds) : entry))
    if (setsIn(lines) !== before) return lines
    const last = lines.at(-1)!
    if (rounds > before) return [...lines, withSets(copyOf(last, newId()), rounds - before)]
    return setsOf(last) > before - rounds ? [...lines.slice(0, -1), withSets(last, setsOf(last) - (before - rounds))] : lines.slice(0, -1)
  })
}

/** One line for each round it was done, to be given numbers of their own. */
export const byRound = (entry: LogEntry, rounds: number, newId: () => string): Lines =>
  Array.from({ length: setsOf(entry) || rounds }, (_, index) => withSets(index === 0 ? entry : copyOf(entry, newId()), 1))

/** The lines made part of the circuit of those above them, or of a new one with them. Returns all that changed. */
export function joined(above: Lines, lines: Lines, all: LogEntry[], newId: () => string): LogEntry[] {
  const circuit = above[0]!.circuit ?? newId()
  const rounds = roundsOf([...(above[0]!.circuit ? all.filter((entry) => entry.circuit === circuit) : above), ...lines])
  return [...(above[0]!.circuit ? [] : above), ...lines].map((entry) => ({ ...(exerciseOf(entry)?.sets ? entry : withSets(entry, rounds)), circuit }))
}

/** The line that stands for the plan once this one is deleted: the next of the same exercise, if all others were only more of it. */
export function heirOf(entry: LogEntry, all: LogEntry[]): LogEntry | undefined {
  const others = linesOf(all).find((lines) => lines.some(({ id }) => id === entry.id))?.filter(({ id }) => id !== entry.id) ?? []
  if (entry.extra || !others[0] || others.some(({ extra }) => !extra)) return undefined
  const { extra: _, ...next } = others[0]
  return { ...next, ...(entry.planned && { planned: entry.planned }) }
}

/** The lines on their own again. Of a circuit of two, the other one is as well. */
export function takenOut(lines: Lines, all: LogEntry[]): LogEntry[] {
  const others = all.filter((entry) => entry.circuit === lines[0]!.circuit && !lines.some(({ id }) => id === entry.id))
  return [...lines, ...(linesOf(others).length === 1 ? others : [])].map(({ circuit: _, ...entry }) => entry)
}

export const withRpe = (entry: LogEntry, rpe: number | undefined) => editEntry(entry, { ...exerciseOf(entry)!, rpe: rpe === undefined ? '' : String(rpe) })

/** What one tap makes of a number. A minus from the last step empties it, which is the way back from a plus by mistake. */
export const nextValue = (value: string | undefined, by: number) => stepped(value, undefined, by) ?? (by < 0 && stepped(value, undefined, 0) ? '' : undefined)
