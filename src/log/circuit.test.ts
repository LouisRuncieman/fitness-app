import { expect, it } from 'vitest'
import { byRound, joined, roundsOf, takenOut, together, withRounds } from './circuit'
import type { Exercise } from './exercise'
import { createEntry, type LogEntry } from './log'

let count = 0
const newId = () => `new${++count}`
const entry = (id: string, exercise: Exercise, circuit?: string): LogEntry => ({ ...createEntry(id, '2027-01-02', new Date(), exercise), ...(circuit && { circuit }) })
const texts = (entries: LogEntry[]) => entries.map(({ raw_text }) => raw_text)

const bench = [
  entry('b1', { name: 'Dumbbell Bench Press', sets: '1', reps: '10', weight: '20' }, 'c'),
  entry('b2', { name: 'Dumbbell Bench Press', sets: '1', reps: '12', weight: '20' }, 'c'),
  entry('b3', { name: 'Dumbbell Bench Press', sets: '1', reps: '7', weight: '22.5' }, 'c'),
]
const raise = entry('r', { name: 'Lateral Raise', sets: '3', reps: '10', weight: '10' }, 'c')

it('has one number of rounds, also where one exercise differs by round', () => {
  expect(roundsOf([...bench, raise])).toBe(3)
  const more = withRounds([...bench, raise], 4, newId)
  expect([roundsOf(more), more.length, texts(more).at(-1), texts(more)[3]]).toEqual([4, 5, 'Lateral Raise 4×10 10kg', texts(bench)[2]])
  expect(withRounds([...bench, raise], 2, newId).map(({ id }) => id)).toEqual(['b1', 'b2', 'r'])
})

it('splits an exercise into its rounds without changing what was done', () => {
  const lines = byRound(raise, 3, newId)
  expect([texts(lines), lines[0]!.id, lines.map(({ extra }) => !!extra)]).toEqual([Array(3).fill('Lateral Raise 1×10 10kg'), 'r', [false, true, true]])
})

it('joins the one above, and keeps circuits after each other apart', () => {
  const [a, b, c, d] = ['Squat', 'Dip', 'Plank', 'Burpee'].map((name, index) => entry(name, { name, ...(index % 2 === 0 && { sets: '3' }) }))
  const first = joined([a!], [b!], [a!, b!, c!, d!], newId)
  const second = joined([c!], [d!], [...first, c!, d!], newId)
  expect(first[0]!.circuit).toBe(first[1]!.circuit)
  expect(second[0]!.circuit).not.toBe(first[0]!.circuit)
  // Its rounds are filled in, and sets that were logged stay.
  expect(first[1]!.exercise!.sets).toBe('3')
  expect(joined(first, [c!], [...first, c!], newId).map(({ id, circuit }) => [id, circuit])).toEqual([['Plank', first[0]!.circuit]])
  expect(takenOut([first[1]!], first).every((entry) => !('circuit' in entry))).toBe(true)
})

it('keeps a circuit in one piece', () => {
  const other = entry('o', { name: 'Run' })
  expect(together([bench[0]!, other, raise]).map(({ id }) => id)).toEqual(['b1', 'r', 'o'])
})
