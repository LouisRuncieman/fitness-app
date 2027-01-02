import { formatExercise, plannedExercise, type Exercise, type PlannedExercise } from './exercise'

/*
 * A plan as lines of text. A circuit stands in square brackets with its rounds, if it says how many:
 * "3 rounds [Push-ups 12 reps; DB row 12 reps]". The brackets may also be lines of their own.
 */

const OPEN = /^(?:(\d+)\s*rounds?\b[^[]*)?\[/i

/** Where the circuit's closing bracket is. Brackets in a name or a note come in pairs. */
function closing(text: string): number {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '[') depth++
    else if (text[i] === ']' && depth-- === 0) return i
  }
  return -1
}

/** "Plank 3 sets 0:30", as a line with sets but no reps is written. */
const SETS = /\s(\d+) sets?(?=$|\s+\d|\s+·)/i

function readLine(text: string, read: (text: string) => PlannedExercise): PlannedExercise {
  const whole = read(text)
  // Not where the sets are already read, nor from a note, which may speak of other sets.
  const sets = !whole.sets && SETS.exec(text.split(' · ')[0]!)
  return sets ? { ...read(text.replace(SETS, '')), sets: sets[1]! } : whole
}

/** The exercises of the lines of a plan, each read by `read`. */
export function parsePlan(items: string[], read: (text: string) => PlannedExercise = plannedExercise): PlannedExercise[] {
  const found: PlannedExercise[] = []
  let circuits = 0
  let open: { id: string; rounds?: string } | undefined
  for (const item of items) {
    let text = item.trim()
    const start = OPEN.exec(text)
    if (start) {
      open = { id: String(++circuits), ...(start[1] && { rounds: start[1] }) }
      text = text.slice(start[0].length)
    }
    // What follows the closing bracket, such as a full stop or a rest, must not keep the circuit open.
    const end = open ? closing(text) : -1
    const after = end < 0 ? '' : text.slice(end + 1).replace(/^[\s.,·:-]+|[\s.]+$/g, '')
    if (end >= 0) text = text.slice(0, end)
    text = text.trim()
    if (text) {
      const { circuit: _, ...exercise } = readLine(text, read)
      // Done every round, so that many sets, as the log has it.
      found.push(open ? { ...exercise, ...(!exercise.sets && open.rounds && { sets: open.rounds }), circuit: open.id } : exercise)
    }
    if (end >= 0) {
      const last = found.at(-1)
      if (after && last) found[found.length - 1] = { ...last, notes: [last.notes, after].filter(Boolean).join(' · ') }
      open = undefined
    }
  }
  return found
}

/** The rounds of the circuit that starts here, if all its exercises are done as often. */
export function roundsFrom(exercises: PlannedExercise[], start: number): string | undefined {
  const { circuit, sets } = exercises[start]!
  if (!circuit || !sets || Number(sets) < 2) return undefined
  for (let i = start + 1; exercises[i]?.circuit === circuit; i++) if (exercises[i]!.sets !== sets) return undefined
  return sets
}

/** Each line without its brackets, and what it says: the circuit says its rounds once. */
export function bareLines(exercises: PlannedExercise[]): [text: string, says: Exercise][] {
  let rounds: string | undefined
  return exercises.map((planned, index) => {
    const { circuit, ...exercise } = planned
    if (circuit !== exercises[index - 1]?.circuit) rounds = roundsFrom(exercises, index)
    const { sets, ...rest }: Exercise = exercise
    const says = circuit && rounds && sets === rounds ? rest : exercise
    return [formatExercise(says), says]
  })
}

/** The lines that `parsePlan` reads back. */
export function formatPlan(exercises: PlannedExercise[]): string[] {
  return bareLines(exercises).map(([text], index) => {
    const circuit = exercises[index]!.circuit
    if (!circuit) return text
    const rounds = roundsFrom(exercises, index)
    const start = circuit !== exercises[index - 1]?.circuit ? `${rounds ? `${rounds} rounds ` : ''}[` : ''
    return `${start}${text}${circuit === exercises[index + 1]?.circuit ? '' : ']'}`
  })
}
