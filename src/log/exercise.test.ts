import { describe, expect, it } from 'vitest'
import { program } from '../program/bundled'
import { formatExercise, isExact, minutesOf, parseExercise, sameExercise, startFromPlan, stepped } from './exercise'
import { lastTimes, notDone } from './history'
import type { LogEntry } from './log'

describe('parseExercise', () => {
  it.each([
    ['Squat 3×5 95kg', { name: 'Squat', sets: '3', reps: '5', weight: '95' }],
    ['squat 3x5 @ 95 kg, felt good', { name: 'squat', sets: '3', reps: '5', weight: '95', notes: 'felt good' }],
    ['S2OH 5×3 RPE 6–7', { name: 'S2OH', sets: '5', reps: '3', rpe: '6–7' }],
    ['DB bench 30 reps 20kg', { name: 'DB bench', reps: '30', weight: '20' }],
    ['Row 45 cal', { name: 'Row', calories: '45' }],
    ['Rowing Machine 7:30 500 m 45 calories', { name: 'Rowing Machine', time: '7:30', distance: '500 m', calories: '45' }],
    ['Run 5.02 km 27:31', { name: 'Run', distance: '5.02 km', time: '27:31' }],
    ['Yoga 20–30 min', { name: 'Yoga', time: '20–30' }],
    ['Sandbag carry 50kg 30 m', { name: 'Sandbag carry', weight: '50', distance: '30 m' }],
    // Whatever does not fit an empty field stays as text.
    ['Dips 3×10 bodyweight +10kg', { name: 'Dips', sets: '3', reps: '10', weight: 'bodyweight', notes: '+10kg' }],
    ['Row 7:30 then 20 min easy', { name: 'Row', time: '7:30', notes: 'then 20 min easy' }],
    ['Push-ups 3x15, then 20 reps', { name: 'Push-ups', sets: '3', reps: '15', notes: 'then 20 reps' }],
    ['Run 10x400m', { name: 'Run 10x400m' }],
    ['Plank 3×30s', { name: 'Plank 3×30s' }],
    ['Assisted pull-ups -20kg', { name: 'Assisted pull-ups -20kg' }],
    ['Plank 30 sec', { name: 'Plank', time: '30 sec' }],
    ['Squat 3x5 95kg rest 3 min', { name: 'Squat', sets: '3', reps: '5', weight: '95', notes: 'rest 3 min' }],
    ['Squat 3×5 95kg rest 2:00', { name: 'Squat', sets: '3', reps: '5', weight: '95', notes: 'rest 2:00' }],
    ['Squat 3×5 95kg rest 90 sec', { name: 'Squat', sets: '3', reps: '5', weight: '95', notes: 'rest 90 sec' }],
    ['Squat 3×5 95kg, 2 min rest', { name: 'Squat', sets: '3', reps: '5', weight: '95', notes: '2 min rest' }],
    ['Squat 60kg x10, 80kg x5, 95kg 3x5', { name: 'Squat', notes: '60kg x10, 80kg x5, 95kg 3x5' }],
    ['Felt rough, stopped early', { name: 'Felt rough, stopped early' }],
    ['5km run', { name: '5km run' }],
  ])('%s', (text, expected) => expect(parseExercise(text)).toEqual(expected))
})

it('every prescription in the program is read in full', () => {
  const planned = program.flatMap(({ exercises }) => exercises)
  expect(planned.length).toBeGreaterThan(30)
  for (const plan of planned) {
    // Digits left over would be numbers that were not understood.
    expect(`${plan.name} ${plan.notes}`.replace('S2OH', '')).not.toMatch(/\d/)
  }
})

it('formatExercise adds units only to plain numbers', () => {
  expect(formatExercise({ name: 'Row', time: '7:30', distance: '1500 m', notes: 'hard' })).toBe('Row 7:30 1500 m · hard')
  expect(formatExercise({ name: 'Dips', sets: '3', weight: 'bodyweight', time: '10' })).toBe('Dips 3 sets bodyweight 10 min')
})

it('sameExercise ignores case, hyphens and plurals', () => {
  expect(sameExercise('Push-ups', 'push up')).toBe(true)
  expect(sameExercise('Squat', 'Front squat')).toBe(false)
})

it('minutesOf', () => {
  expect(['20', '7:30', '1:05:00', '12,5 min', '30 sec', '1h', '1 h 10 min', '1h30', '45 min.', 'ages', '15–20', undefined].map(minutesOf)).toEqual([20, 7.5, 65, 12.5, 0.5, 60, 70, 90, 45, undefined, undefined, undefined])
})

it('a plan never fills in a range or the effort', () => {
  const plan = parseExercise('Squat 3×5 90–100kg RPE 6')
  expect(startFromPlan(plan)).toEqual({ name: 'Squat', sets: '3', reps: '5' })
  expect(['Squat 3×5 95kg RPE 7', 'Row 45 cal', 'Squat 3×5 90–100kg', 'S2OH 5×3', 'Push-ups'].map((text) => isExact(parseExercise(text)))).toEqual([true, true, false, false, false])
})

describe('history', () => {
  const entry = (date: string, raw_text: string, more: Partial<LogEntry> = {}): LogEntry => ({ id: raw_text, date, logged_at: '', raw_text, ...more })

  it('finds the last time, including in old free text', () => {
    const entries = [entry('2026-12-29', 'Squat 3×5 95kg'), entry('2026-12-29', 'Squats 1x3 100kg'), entry('2026-12-20', 'Squat 3×5 90kg'), entry('2026-12-30', 'Squat 1×1 120kg')]
    const lastTime = lastTimes(entries)
    const last = lastTime('squat', '2026-12-30')!
    expect([last.date, last.exercises.map(({ weight }) => weight)]).toEqual(['2026-12-29', ['95', '100']])
    expect(lastTime('Deadlift', '2026-12-30')).toBeUndefined()
    expect(lastTime('', '2026-12-30')).toBeUndefined()
  })

  it('takes each planned exercise off once', () => {
    const [row, squat, rowAgain] = ['Row 45 cal', 'Squat 3×5', 'Row 45 cal'].map(parseExercise)
    expect(notDone([row!, squat!, rowAgain!], [entry('', 'Row 45 cal')])).toEqual([squat, rowAgain])
    expect(notDone([squat!], [entry('', 'Front squat', { planned: 'Squat 3×5' })])).toEqual([])
    // The later one of the same name, done first.
    const heavy = parseExercise('Squat 1×1')
    expect(notDone([heavy, squat!], [entry('', 'Squat 3×5', { planned: 'Squat 3×5' })])).toEqual([heavy])
    expect(notDone([squat!], [entry('', 'Strength', { watch: { kind: 'x', seconds: 1 } })])).toEqual([squat])
  })
})

it('starts from last time where the plan leaves it open', () => {
  const from = (plan: string, last: string) => formatExercise(startFromPlan(parseExercise(plan), parseExercise(last)))
  expect(from('Squat 3×5 90–100kg', 'Squat 3×5 95kg RPE 8')).toBe('Squat 3×5 95kg')
  // An easier day than last time.
  expect(from('Squat 3×5 70–80kg', 'Squat 3×5 95kg')).toBe('Squat 3×5')
  expect(from('Row 4×8–10', 'Row 4×9 40kg')).toBe('Row 4×9 40kg')
  expect(from('Squat 5×3 100kg', 'Squat 3×5 95kg')).toBe('Squat 5×3 100kg')
})

it('needs no numbers for what had no weight last time either', () => {
  const exact = (plan: string, last: string) => isExact(parseExercise(plan), parseExercise(last))
  expect([exact('Push-ups 3×20', 'Push-ups 3×18'), exact('S2OH 5×3', 'S2OH 5×3 60kg'), exact('Push-ups 3×15–20', 'Push-ups 3×18'), exact('Farmer carry 40 m', 'Farmer carry 40 m 32kg')]).toEqual([true, false, false, false])
})

it('steps a number up and down', () => {
  expect([stepped('95', undefined, 2.5), stepped('97,5', undefined, -2.5), stepped('', '80', 2.5), stepped('80 kg', undefined, 2.5), stepped('', undefined, 1)]).toEqual(['97.5', '95', '82.5', '82.5', '1'])
  expect([stepped('1', undefined, -1), stepped('bodyweight', undefined, 2.5), stepped('8–10', undefined, 1)]).toEqual([undefined, undefined, undefined])
})
