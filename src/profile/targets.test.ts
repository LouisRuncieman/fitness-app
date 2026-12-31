import { expect, it, vi } from 'vitest'
import type { LogEntry } from '../log/log'
import { checker, describeTarget, parseTarget } from './targets'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const NAMES = ['Squat', 'Bench press', 'Deadlift', 'Push-ups', 'Pull-ups', 'Plank', 'Row', 'Muscle-up']
const TODAY = '2026-12-31'
const read = (title: string) => {
  const target = parseTarget(title, NAMES)
  return target && describeTarget(target)
}

it.each([
  ['Deadlift 200 kg', 'Deadlift at 200 kg or more'],
  ['Hit a 100kg bench', 'Bench press at 100 kg or more'],
  ['Squat 140 kg for 5', 'Squat at 140 kg or more for 5 reps'],
  ['Squat 3x5 at 120', 'Squat at 120 kg or more, 3×5'],
  ['Deadlift 200 kg by June', 'Deadlift at 200 kg or more'],
  ['10 pull-ups', 'Pull-ups, 10 reps in one set'],
  ['Do 50 push ups in a row', 'Push-ups, 50 reps in one set'],
  ['First muscle-up', 'Muscle-up, 1 rep'],
  ['Plank for 3 minutes', 'Plank for 3 min'],
  ['Row 2 km under 8 minutes', 'Row, 2 km in 8 min or less'],
  ['Run 10 km', 'a run of 10 km or more'],
  ['5k under 25 minutes', 'a run of 5 km in 25:00 or less'],
  ['Sub 20 5k', 'a run of 5 km in 20:00 or less'],
  ['Run 5 km in 24:30', 'a run of 5 km in 24:30 or less'],
  ['Run 10 km in 8 weeks', 'a run of 10 km or more'],
  ['Half marathon under 2 hours', 'a run of a half marathon in 2:00:00 or less'],
  ['Sub 4 marathon', 'a run of a marathon in 4:00:00 or less'],
  ['Marathon in 3 h 45', 'a run of a marathon in 3:45:00 or less'],
  ['Run 30 km a week', '30 km of running in one week'],
  ['Run 1000 km this year', '1000 km of running in one year'],
  ['Run 10 km this year', 'a run of 10 km or more'],
  ['100 day streak', '100 days in a row with the minimum done'],
  ['Train 30 days in a row', '30 days in a row with the minimum done'],
  ['VO2 max 55', 'a VO2 max of 55 from Garmin'],
])('checks "%s"', (title, text) => expect(read(title)).toBe(text))

it.each(['Lose 5 kg', 'Weigh 80 kg', 'Total 500 kg', 'Feel less tired', 'Touch my toes', '15% body fat', 'Run 3 times a week', 'Run 5 km at 5:00 per km', 'Couch to 5k', 'Bench 1.5x bodyweight', 'Squat 315 lb', 'Run more', 'Yoga every week', 'Walk 10 km', 'Sleep 8 hours', ''])('leaves "%s" to the user, or to a log that says the same', (title) => {
  const target = parseTarget(title, NAMES)
  if (title === 'Walk 10 km') expect(target).toMatchObject({ kind: 'distance', name: 'Walk' })
  else expect(target).toBeUndefined()
})

const entry = (date: string, raw_text: string, more: Partial<LogEntry> = {}): LogEntry => ({ id: `${date}${raw_text}`, date, logged_at: '', raw_text, ...more })
const run = (date: string, metres: number, seconds: number) => entry(date, 'Run', { watch: { kind: 'running', metres, seconds } })
const check = (title: string, entries: LogEntry[], since?: string) => checker({ entries, schedule: [], today: TODAY, body: new Map([['2026-12-20', { vo2Max: 51.2 }]]) })(parseTarget(title, NAMES)!, since)

it('finds the first day a lift was reached', () => {
  const log = [entry('2026-12-28', 'Deadlift 3×3 190kg'), entry('2026-12-30', 'Deadlift 1×1 205kg'), entry('2026-12-29', 'Deadlift 1×1 200kg'), entry('2027-02-01', 'Deadlift 1×1 300kg')]
  expect(check('Deadlift 200 kg', log)).toEqual({ reachedOn: '2026-12-29', text: 'Best so far: 205 kg, Wed 30 Dec', part: 1 })
  expect(check('Deadlift 200 kg', log, '2026-12-30').reachedOn).toBe('2026-12-30')
  // It starts again for someone who did it before.
  expect(check('Deadlift 200 kg', log, '2026-12-31')).toEqual({ before: '200 kg, Tue 29 Dec' })
  expect(check('Deadlift 200 kg for 3', log)).toEqual({ text: 'Best so far: 190 kg, Mon 28 Dec', part: 0.95 })
  expect(check('Squat 100 kg', log)).toEqual({})
})

it('counts one set, and what is on one line', () => {
  const log = [entry('2026-12-28', 'Pull-ups 5×8'), entry('2026-12-29', 'Plank 2:30'), entry('2026-12-30', 'Row 8:10 2 km')]
  expect(check('10 pull-ups', log)).toEqual({ text: 'Best so far: 8 reps, Mon 28 Dec', part: 0.8 })
  expect(check('Plank 2 minutes', log).reachedOn).toBe('2026-12-29')
  expect(check('Row 2 km under 8 minutes', log)).toMatchObject({ text: 'Best so far: 8:10, Wed 30 Dec' })
  expect(check('Row 2 km under 8 minutes', log).reachedOn).toBeUndefined()
})

it('takes runs from the watch, also when they stop a little short', () => {
  const log = [run('2026-12-21', 4000, 1100), run('2026-12-22', 4980, 1510), run('2026-12-24', 10_000, 2950)]
  expect(check('Run 5 km', log).reachedOn).toBe('2026-12-22')
  // Ten kilometres at a pace that is fast enough for five.
  expect(check('5k under 25 minutes', log)).toMatchObject({ reachedOn: '2026-12-24', text: 'Best so far: 24:35, Thu 24 Dec' })
  expect(check('5k under 24 minutes', log).reachedOn).toBeUndefined()
  expect(check('Run 18 km a week', log).reachedOn).toBe('2026-12-24')
  expect(check('Run 20 km a week', log)).toMatchObject({ text: 'Best so far: 19 km, Thu 24 Dec' })
})

it('counts days in a row, and reads VO2 max', () => {
  const log = ['2026-12-26', '2026-12-28', '2026-12-29', '2026-12-30'].map((date) => entry(date, 'Done', { minimum: true }))
  expect(check('3 day streak', log).reachedOn).toBe('2026-12-30')
  expect(check('4 day streak', log)).toEqual({ text: 'Now: 3 days', part: 0.75 })
  expect([check('VO2 max 51', log).reachedOn, check('VO2 max 52', log).reachedOn]).toEqual(['2026-12-20', undefined])
})
