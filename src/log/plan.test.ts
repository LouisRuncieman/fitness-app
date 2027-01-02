import { expect, it } from 'vitest'
import { minimumMoves } from '../watch/minimumWork'
import { parseProgram } from '../program/program'
import { programCsv } from '../program/pack'
import { formatPlan, parsePlan } from './plan'

it('reads a circuit in square brackets, with its rounds', () => {
  expect(parsePlan(['Squat 3×5 95kg', '3 rounds [Push-ups 12 reps', 'DB row 12 reps 12.5kg]', 'Plank 0:30'])).toEqual([
    { name: 'Squat', sets: '3', reps: '5', weight: '95' },
    { name: 'Push-up', sets: '3', reps: '12', circuit: '1' },
    { name: expect.stringMatching(/row/i), sets: '3', reps: '12', weight: '12.5', circuit: '1' },
    { name: 'Plank', time: '0:30' },
  ])
})

it('writes back what it reads, with brackets of their own lines or not', () => {
  const lines = ['Squat 3×5 95kg', '3 rounds [Push-up 12 reps', 'Burpee 10 reps]', '[Front Squat 10 reps', 'Push-up 5 reps]']
  expect(formatPlan(parsePlan(lines))).toEqual(lines)
  expect(parsePlan(['[', 'Burpee 10 reps', ']'])).toEqual([{ name: 'Burpee', reps: '10', circuit: '1' }])
})

it('keeps a circuit through the program file', () => {
  const csv = 'Date,Day,Session,Goal session,15-minute minimum,Type,Exercises\n2027-01-02,Sat,Metcon,Go,Go,conditioning,2 rounds [Burpee 10 reps; Push-up 5 reps]'
  const days = parseProgram(csv)
  expect(days[0]!.exercises.map(({ circuit, sets }) => [circuit, sets])).toEqual([['1', '2'], ['1', '2']])
  expect(parseProgram(programCsv(days))[0]!.exercises).toEqual(days[0]!.exercises)
})

it('takes a minimum that is done in rounds as a circuit', () => {
  const day = (minimum: string) => ({ date: '2027-01-02', session: 'Metcon', goal: '', minimum, type: 'conditioning' as const, exercises: [] })
  expect(minimumMoves(day('15 min. Non-stop rounds with 12.5kg dumbbells: 10 front squats, 10 burpees.')).map(({ circuit }) => circuit)).toEqual(['1', '1'])
  expect(minimumMoves(day('15 min. Rounds: 12 front squats, 10 reverse lunges each leg, 30 sec plank.')).map(({ reps, time }) => reps ?? time)).toEqual(['12', '10', '30 sec'])
  expect(minimumMoves(day('15 min with 12.5kg dumbbells: 10 front squats, 10 burpees.')).map(({ circuit }) => circuit)).toEqual([undefined, undefined])
})

it('does not let what follows the bracket, or brackets within, stretch or cut a circuit', () => {
  const read = (line: string) => parsePlan(line.split(';')).map(({ name, circuit, notes }) => [name, circuit, notes])
  expect(read('3 rounds [Burpee 10 reps; Push-up 10 reps].; Row 2000 m')).toEqual([['Burpee', '1', undefined], ['Push-up', '1', undefined], ['Rowing Machine', undefined, undefined]])
  expect(read('[Burpee 10 reps] rest 1 min; Row 2000 m')).toEqual([['Burpee', '1', 'rest 1 min'], ['Rowing Machine', undefined, undefined]])
  expect(read('[Burpee 10 reps · go [easy]; Push-up 5 reps]').map(([, circuit]) => circuit)).toEqual(['1', '1'])
})

it('reads back sets that differ within a circuit', () => {
  const exercises = [{ name: 'Burpee', sets: '3', circuit: '1' }, { name: 'Plank', sets: '2', time: '0:30', circuit: '1' }]
  expect(parsePlan(formatPlan(exercises))).toEqual(exercises)
})

it('leaves sets that a note speaks of in the note', () => {
  const [squat, row] = parsePlan(['Squat 3×5 95kg, drop 2 sets', 'Row 500 m · add 2 sets'])
  expect([squat!.sets, row!.sets]).toEqual(['3', undefined])
})
