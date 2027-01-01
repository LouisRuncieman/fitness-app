import { parseExercise, type Exercise } from './exercise'
import { createEntry, type LogEntry } from './log'

/** One move of a circuit or superset, as typed. */
export interface Move {
  name: string
  /** Reps, or a time or distance such as "30 sec" or "200 m". */
  amount: string
  weight: string
}

export interface Circuit {
  /** Made with the form, so saving it again after the app was closed does not add it twice. */
  id: string
  date: string
  rounds: string
  moves: Move[]
}

export const emptyMove = (): Move => ({ name: '', amount: '', weight: '' })
export const emptyCircuit = (date: string): Circuit => ({ id: crypto.randomUUID(), date, rounds: '', moves: [emptyMove(), emptyMove()] })

const KEY = 'circuitDraft'

/** What was being typed, if Android closed the app in the middle of it. */
export function readCircuit(): Circuit | undefined {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Circuit | null
    return found && Array.isArray(found.moves) ? found : undefined
  } catch {
    return undefined
  }
}

export function writeCircuit(circuit: Circuit | undefined) {
  if (circuit) localStorage.setItem(KEY, JSON.stringify(circuit))
  else localStorage.removeItem(KEY)
}

function moveOf({ name, amount, weight }: Move, rounds: string): Exercise {
  const how = amount.trim()
  // A number alone is reps. Otherwise it says what it is.
  const read: Partial<Exercise> | undefined = /^\d+(\s*[–-]\s*\d+)?$/.test(how) ? { reps: how } : how ? parseExercise(`x ${how}`) : undefined
  const { reps, time, distance } = read ?? {}
  const isRead = reps || time || distance
  return { name, sets: rounds, reps, time, distance, weight, ...(how && !isRead && { notes: how }) }
}

/** Each move is an entry like any other, so its history and bests count it. They share an id that keeps them together. */
export function circuitEntries({ id, date, rounds, moves }: Circuit, now: Date): LogEntry[] {
  return moves.filter(({ name }) => name.trim()).map((move, index) => ({ ...createEntry(`${id}-${index + 1}`, date, now, moveOf(move, rounds.trim())), circuit: id }))
}

/** "Superset" of two, "Circuit" of more, and the rounds, for the entries of one. */
export function circuitTitle(entries: LogEntry[]): string {
  const rounds = entries[0]?.exercise?.sets
  return [new Set(entries.map(({ exercise }) => exercise?.name)).size === 2 ? 'Superset' : 'Circuit', rounds && `${rounds} ${rounds === '1' ? 'round' : 'rounds'}`].filter(Boolean).join(' · ')
}
