import { expect, it } from 'vitest'
import { createEntry, type LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'
import { minimumMissing, minimumMoves } from './minimumWork'

const plan = (minimumExercise: string, type: ProgramDay['type'] = 'powerlifting', exercises: string[] = [], date = '2027-01-04'): ProgramDay => ({
  date, session: 'x', goal: '', minimum: '', minimumExercise, type, exercises: exercises.map((name) => ({ name })),
})
const did = (name: string) => createEntry(name, '2027-01-04', new Date(), { name })
const watch = (kind: string): LogEntry => ({ id: kind, date: '2027-01-04', logged_at: '', raw_text: kind, watch: { kind, seconds: 900 } })

it('wants every named lift in the log', () => {
  const both = plan('Squat and deadlift, 1 work set each')
  expect(minimumMissing(both, [watch('strengthTraining')])).toBe('Squat and Deadlift')
  expect(minimumMissing(both, [did('Back squat')])).toBe('Deadlift')
  expect(minimumMissing(both, [did('Squat'), did('Deadlift')])).toBeUndefined()
  expect(minimumMissing(plan('S2OH technique, 1–2 work sets'), [did('Push Press')])).toBeUndefined()
  expect(minimumMissing(plan('Squat technique'), [did('Front Squat')])).toBe('Squat')
})

it('takes the watch for runs and yoga, and one move for a light day', () => {
  expect(minimumMissing(plan('Jog', 'running'), [watch('running')])).toBeUndefined()
  expect(minimumMissing(plan('Jog', 'running'), [watch('strengthTraining')])).toBe('Run')
  expect(minimumMissing(plan('Focused yoga', 'yoga'), [watch('yoga')])).toBeUndefined()
  // A few minutes after a run are not the day's yoga.
  const short = { ...watch('yoga'), watch: { kind: 'yoga', seconds: 180 } }
  expect(minimumMissing(plan('Focused yoga', 'yoga'), [short, watch('running')])).toBe('Yoga')
  expect(minimumMissing(plan('Focused yoga', 'yoga', [], '2027-01-01'), [short])).toBeUndefined()
  const light = plan('Light push-ups and core', 'calisthenics', ['Push-up', 'Core'])
  expect([minimumMissing(light, []), minimumMissing(light, [did('Push-up')])]).toEqual(['Exercises', undefined])
  expect(minimumMissing(plan('Light push-ups and core', 'calisthenics', ['Push-up', 'Core']), [did('Plank')])).toBeUndefined()
  expect(minimumMissing(plan('Metcon movements, a few reps each', 'conditioning'), [watch('crossTraining')])).toBeUndefined()
})

it('asks nothing of earlier days or days without a minimum exercise', () => {
  expect(minimumMissing(plan('Squat', 'powerlifting', [], '2027-01-01'), [])).toBeUndefined()
  expect(minimumMissing(plan(''), [])).toBeUndefined()
})

it('offers the moves the minimum lists, where the program names none', () => {
  const metcon = { ...plan('', 'conditioning', ['Sandbag Squat']), minimumExercise: undefined, minimum: 'Home, 15 min, RPE 8. Non-stop rounds with 12.5kg dumbbells: 10 ground to overhead, 10 floor presses, 10 front squats, 10 burpees. Record your rounds.' }
  expect(minimumMoves(metcon)).toEqual([
    { name: 'Dumbbell Ground to Overhead', reps: '10', weight: '12.5', circuit: '1' },
    { name: 'Dumbbell Floor Press', reps: '10', weight: '12.5', circuit: '1' },
    { name: 'Dumbbell Front Squat', reps: '10', weight: '12.5', circuit: '1' },
    { name: 'Burpee', reps: '10', circuit: '1' },
  ])
  expect(minimumMoves({ ...metcon, minimum: 'Rounds: 10 front squats, 10 mystery moves.' })).toEqual(metcon.exercises)
})
