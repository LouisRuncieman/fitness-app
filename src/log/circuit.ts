import type { LogEntry } from './log'

/*
 * A circuit or superset is exercises that share an id. It begins as an empty box, which is remembered here
 * until its first exercise is in the log.
 */
export interface EmptyCircuit {
  id: string
  date: string
}

const KEY = 'circuitBox'

export function readCircuit(): EmptyCircuit | undefined {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? 'null') as EmptyCircuit | null
    return typeof found?.id === 'string' && typeof found.date === 'string' ? found : undefined
  } catch {
    return undefined
  }
}

export function writeCircuit(circuit: EmptyCircuit | undefined) {
  if (circuit) localStorage.setItem(KEY, JSON.stringify(circuit))
  else localStorage.removeItem(KEY)
}

/** "Superset" of two exercises, "Circuit" otherwise, and the rounds. */
export function circuitTitle(entries: LogEntry[]): string {
  const rounds = entries[0]?.exercise?.sets
  return [new Set(entries.map(({ exercise }) => exercise?.name)).size === 2 ? 'Superset' : 'Circuit', rounds && `${rounds} ${rounds === '1' ? 'round' : 'rounds'}`].filter(Boolean).join(' · ')
}
