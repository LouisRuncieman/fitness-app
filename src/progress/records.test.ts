import { expect, it } from 'vitest'
import type { Exercise } from '../log/exercise'
import type { LogEntry } from '../log/log'
import { placeOf, toWeeks, trainedDays, weeksFrom } from './days'
import { estimateMax, liftNames, liftsIn, maxByDay } from './lifts'
import { decodeLog, encodeEntries } from '../log/log'
import { overview } from './overview'
import { recordsIn } from './records'
import { runsIn } from './runs'

const typed = (date: string, exercise: Exercise, more: Partial<LogEntry> = {}): LogEntry => ({ id: date + exercise.name, date, logged_at: '', raw_text: '', exercise, ...more })
const ran = (date: string, km: number, minutes: number, heartRate?: number): LogEntry => ({ id: `w${date}${km}`, date, logged_at: '', raw_text: '', watch: { kind: 'running', seconds: minutes * 60, metres: km * 1000, ...(heartRate && { heartRate }) } })

it('estimates a max from the reps done and left', () => {
  expect(estimateMax(100, 1)).toBe(100)
  expect(estimateMax(100, 5)).toBeCloseTo(116.7, 1)
  expect(estimateMax(100, 5, 8)).toBeCloseTo(123.3, 1)
  expect(estimateMax(100, 1, 10)).toBe(100)
  expect(estimateMax(20, 20)).toBeUndefined()
})

it('reads sets as they are typed', () => {
  const read = (exercise: Partial<Exercise>) => {
    const [lift] = liftsIn([typed('2026-12-29', { name: 'Squat', ...exercise })])
    return lift && [lift.weight, lift.reps, lift.sets, lift.volume]
  }
  expect(read({ sets: '3', reps: '5', weight: '92,5' })).toEqual([92.5, 5, 3, 1387.5])
  expect(read({ reps: '5,5,5', weight: '100' })).toEqual([100, 5, 3, 1500])
  expect(read({ reps: '5, 5, 4', weight: '90 kg' })).toEqual([90, 5, 3, 1260])
  expect(read({ sets: '3', reps: '6–8', weight: '20' })).toEqual([20, 6, 3, 360])
  expect(read({ sets: '3', reps: '5', weight: '90–100kg' })).toEqual([90, 5, 3, 1350])
  expect(read({ sets: '3', reps: '10/10', weight: '20' })).toEqual([20, 10, 3, 600])
  for (const weight of ['bodyweight', 'BW+10', '2×20', '200 lb', '']) expect(read({ sets: '3', reps: '5', weight })).toBeUndefined()
  // From before the log had fields.
  expect(liftsIn([{ id: '1', date: '2026-12-29', logged_at: '', raw_text: 'Squat 3×5 95kg RPE 7' }])[0]).toMatchObject({ weight: 95, max: 95 * (1 + 8 / 30) })
})

it('takes the best set of a day, and one name for an exercise', () => {
  const lifts = liftsIn([
    typed('2026-12-29', { name: 'Squat', reps: '5', weight: '80' }),
    typed('2026-12-29', { name: 'squats', reps: '5', weight: '100' }),
    typed('2026-12-30', { name: 'Bench', reps: '5', weight: '60' }),
    typed('2027-01-01', { name: 'Squat', reps: '5', weight: '90' }),
  ])
  expect(maxByDay(lifts.filter(({ key }) => key === 'squat')).map(({ weight }) => weight)).toEqual([100, 90])
  expect(liftNames(lifts).map(({ name }) => name)).toEqual(['Squat', 'Bench'])
})

it('reads runs from the watch, and typed ones where there is none', () => {
  const runs = runsIn([
    ran('2026-12-30', 5, 25, 150),
    typed('2026-12-30', { name: 'Easy run', time: '25', distance: '5 km' }),
    typed('2026-12-29', { name: 'Run', time: '30', distance: '5km' }, { summary: true }),
    typed('2026-12-29', { name: 'Easy run', time: '30', distance: '5 km' }),
    typed('2026-12-28', { name: 'Run', sets: '5', reps: '1', time: '2', distance: '400 m' }),
    typed('2026-12-28', { name: 'Row', time: '8', distance: '2 km' }),
    ran('2026-12-27', 0.2, 2),
    typed('2026-12-27', { name: 'Treadmill', time: '30', distance: '5 km' }),
    // Without a name, only the plan says that it was a run.
    typed('2026-12-26', { name: 'Workout', time: '30', distance: '5 km' }, { summary: true }),
    typed('2026-12-25', { name: 'Workout', time: '30', distance: '5 km' }, { summary: true }),
  ], new Set(['2026-12-26']))
  expect(runs).toEqual([
    { date: '2026-12-26', km: 5, seconds: 1800, pace: 360 },
    { date: '2026-12-27', km: 5, seconds: 1800, pace: 360 },
    { date: '2026-12-29', km: 5, seconds: 1800, pace: 360 },
    { date: '2026-12-30', km: 5, seconds: 1500, pace: 300, heartRate: 150, metresPerBeat: 5000 / 3750 },
  ])
})

it('finds the records, dated when they were first set', () => {
  const entries = [
    typed('2026-12-29', { name: 'Squat', sets: '3', reps: '5', weight: '100' }),
    typed('2026-12-31', { name: 'Squat', sets: '3', reps: '5', weight: '100' }),
    typed('2026-12-31', { name: 'Squat', sets: '1', reps: '8', weight: '90' }),
    ran('2026-12-30', 5, 25),
    ran('2027-01-01', 2, 8),
    ran('2027-01-09', 50, 100),
  ]
  expect(recordsIn(entries, trainedDays(entries, [], '2027-01-01', 15), new Set())).toEqual({
    lifts: [{ label: 'Squat', text: '100 kg × 5', date: '2026-12-29' }],
    runs: [
      { label: 'Longest run', text: '5.00 km', date: '2026-12-30' },
      { label: 'Fastest run', text: '4:00/km', date: '2027-01-01' },
      { label: 'Fastest over 5 km', text: '5:00/km', date: '2026-12-30' },
    ],
    time: [{ label: 'Longest day', text: '25 min', date: '2026-12-30' }, { label: 'Biggest week', text: '63 min', date: '2026-12-29' }, { label: 'Longest streak', text: '3 days' }],
  })
  expect(recordsIn([], [], new Set())).toEqual({ lifts: [], runs: [], time: [] })
})

it('counts more reps at the same weight as a record', () => {
  const squat = (date: string, reps: string) => typed(date, { name: 'Squat', sets: '1', reps, weight: '100' })
  const entries = [squat('2026-12-28', '5'), squat('2026-12-30', '8')]
  expect(recordsIn(entries, trainedDays(entries, [], '2026-12-31', 15), new Set()).lifts).toEqual([{ label: 'Squat', text: '100 kg × 8', date: '2026-12-30' }])
})

it('counts the running of the last four weeks on the overview', () => {
  const entries = [ran('2026-12-03', 7, 40), ran('2026-12-04', 5, 25), ran('2026-12-31', 3, 15)]
  const log = decodeLog(encodeEntries(entries))
  const card = overview(log, trainedDays(entries, [], '2026-12-31', 15), [], '2026-12-31').find(({ page }) => page === 'running')!
  expect([card.value, card.lines[0]]).toEqual(['8.0 km', 'last 4 weeks'])
})

it('has the same weeks everywhere', () => {
  const days = trainedDays([ran('2026-12-23', 5, 25)], [], '2027-01-05', 15)
  expect(weeksFrom('2026-12-23', '2027-01-05')).toEqual(toWeeks(days).map(({ from, to }) => ({ from, to })))
  expect([placeOf('2027-01-01', '2026-12-31', '2027-01-04'), placeOf('2027-01-01', '2027-01-01', '2027-01-01')]).toEqual([0.25, 0.5])
})
