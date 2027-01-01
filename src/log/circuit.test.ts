import { expect, it } from 'vitest'
import { asOne, byRound, heirOf, inPlaces, roundsOf, together, withRounds } from './circuit'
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

it('puts a dropped exercise in its circuit, keeps two circuits apart, and lets one go', () => {
  const [a, b, c] = ['Squat', 'Dip', 'Plank'].map((name, index) => entry(name, { name, ...(index === 0 && { sets: '4' }) }))
  const both = inPlaces([{ lines: [a!], circuit: 'x' }, { lines: [b!], circuit: 'x' }, { lines: [c!], circuit: 'y' }])
  expect(both.map(({ circuit, exercise }) => [circuit, exercise!.sets])).toEqual([['x', '4'], ['x', '4'], ['y', '1']])
  const out = inPlaces([{ lines: [both[1]!] }, { lines: [both[0]!], circuit: 'x' }])
  expect('circuit' in out[0]!).toBe(false)
  // What was not moved is the very same entry, so it is not written again.
  expect(out[1]).toBe(both[0])
})

it('makes one line of rounds that were all the same', () => {
  const lines = byRound(raise, 3, newId)
  expect(asOne(lines)).toMatchObject({ id: 'r', raw_text: 'Lateral Raise 3×10 10kg' })
  expect(asOne(bench)).toBeUndefined()
})

it('keeps a circuit in one piece', () => {
  const other = entry('o', { name: 'Run' })
  expect(together([bench[0]!, other, raise]).map(({ id }) => id)).toEqual(['b1', 'r', 'o'])
})

it('never changes sets that were logged otherwise', () => {
  const squat = entry('s', { name: 'Squat', sets: '5', reps: '5' }, 'd')
  const push = entry('p', { name: 'Push-up', sets: '3', reps: '10' }, 'd')
  expect(texts(withRounds([squat, push], 4, newId))).toEqual(['Squat 4×5', 'Push-up 3×10'])
  expect(texts(withRounds([squat, push], 6, newId))).toEqual(['Squat 6×5', 'Push-up 3×10'])
  expect(byRound(push, 5, newId)).toHaveLength(3)
  const range = entry('q', { name: 'Dip', sets: '3–4', reps: '8' })
  expect(texts(inPlaces([{ lines: [squat], circuit: 'd' }, { lines: [range], circuit: 'd' }]))).toEqual(['Squat 5×5', 'Dip 3–4×8'])
})

it('reads the rounds of a circuit from before as they were', () => {
  const push = entry('p', { name: 'Push-up', sets: '3', reps: '10' }, 'd')
  const more: LogEntry = { ...entry('m', { name: 'Push-up', sets: '3', reps: '8' }, 'd'), extra: true }
  const row = entry('r', { name: 'Barbell Row', sets: '3', reps: '10' }, 'd')
  expect(roundsOf([push, more, row])).toBe(3)
  expect(texts(withRounds([push, more, row], 4, newId))).toEqual(['Push-up 4×10', 'Push-up 3×8', 'Barbell Row 4×10'])
})

it('lets the next line stand for the plan when the first is deleted', () => {
  const [first, second] = byRound({ ...raise, planned: 'Lateral Raise 3×10' }, 3, newId)
  expect(heirOf(first!, [first!, second!])).toMatchObject({ id: second!.id, planned: 'Lateral Raise 3×10' })
  expect(heirOf(first!, [first!, second!])).not.toHaveProperty('extra')
  const [alone, next] = [first!, second!].map(({ circuit: _, ...rest }) => rest)
  expect(heirOf(alone!, [alone!, next!])).toMatchObject({ id: second!.id, planned: 'Lateral Raise 3×10' })
  const single = { ...alone!, planned: 'Lateral Raise 1×10' }
  expect(heirOf(single, [single, next!])).toBeUndefined()
  expect([heirOf(second!, [first!, second!]), heirOf(first!, [first!])]).toEqual([undefined, undefined])
})

it('takes a set of the minimum for itself when it stands alone, and never for the planned lift', () => {
  const minimum = (name: string): LogEntry => ({ ...entry(name, { name, sets: '1', reps: '10' }, 'd'), extra: true })
  expect(texts(withRounds([minimum('Push-up'), minimum('Dumbbell Row')], 2, newId))).toEqual(['Push-up 2×10', 'Dumbbell Row 2×10'])
  const planned = { ...entry('p', { name: 'Squat', sets: '5', reps: '3' }), planned: 'Squat 5×3' }
  const light: LogEntry = { ...entry('l', { name: 'Squat', sets: '1', reps: '3' }), extra: true }
  expect(heirOf(planned, [light, planned])).toBeUndefined()
  // Other sets of an older circuit are not more rounds.
  const push = entry('a', { name: 'Push-up', sets: '3', reps: '10' }, 'd')
  const last: LogEntry = { ...entry('b', { name: 'Push-up', sets: '1', reps: '8' }, 'd'), extra: true }
  expect(roundsOf([push, last, entry('c', { name: 'Dip', sets: '3', reps: '8' }, 'd')])).toBe(3)
})

it('takes three rows of a distance for three rounds', () => {
  const rows = ['x1', 'x2', 'x3'].map((id) => entry(id, { name: 'Rowing Machine', time: '2', distance: `${id} m` }))
  const inside = inPlaces([{ lines: rows, circuit: 'n' }])
  expect([roundsOf(inside), inside.map(({ exercise }) => exercise!.sets)]).toEqual([3, ['1', '1', '1']])
})
