import { expect, it, vi } from 'vitest'
import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'
import { fieldsOf, targetOf } from '../screens/goalFields'
import { checker, exerciseChoices, HALF_MARATHON, isTarget, titleOf, type Target } from './targets'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const TODAY = '2026-12-31'

it.each<[string, Target]>([
  ['Deadlift 192.5 kg', { kind: 'lift', name: 'Deadlift', kg: 192.5 }],
  ['Run 10 km', { kind: 'run', km: 10 }],
  ['Run a half marathon', { kind: 'run', km: HALF_MARATHON }],
  ['5 km in 25:00', { kind: 'run', km: 5, seconds: 1500 }],
  ['Half marathon in 1:55:30', { kind: 'run', km: HALF_MARATHON, seconds: 6930 }],
  ['Run 7.5 km', { kind: 'run', km: 7.5 }],
  ['Pull-ups × 10', { kind: 'reps', name: 'Pull-ups', reps: 10 }],
  ['Plank for 2:05', { kind: 'hold', name: 'Plank', seconds: 125 }],
  ['100 days in a row', { kind: 'streak', days: 100 }],
])('calls it "%s", and the form gives it back unchanged', (title, target) => {
  expect(titleOf(target)).toBe(title)
  expect(isTarget(target)).toBe(true)
  expect(targetOf(fieldsOf(target))).toEqual(target)
})

it('waits until everything is filled in, and refuses a slip', () => {
  const lift = fieldsOf({ kind: 'lift', name: 'Squat', kg: 100 })
  expect(targetOf({ ...lift, amount: '102,5' })).toMatchObject({ kg: 102.5 })
  for (const more of [{ amount: '' }, { amount: '0' }, { amount: '10 x' }, { name: '' }, { subject: '' as const }]) expect(targetOf({ ...lift, ...more })).toBeUndefined()
  const run = fieldsOf({ kind: 'run', km: 5, seconds: 1500 })
  // 25 seconds instead of 25 minutes.
  for (const more of [{ minutes: '' }, { minutes: '', seconds: '25' }, { minutes: 'x' }, { distance: 'other', amount: '' }]) expect(targetOf({ ...run, ...more })).toBeUndefined()
  expect(targetOf({ ...fieldsOf({ kind: 'reps', name: 'Dips', reps: 5 }), amount: '5.5' })).toBeUndefined()
})

it.each([undefined, null, {}, { kind: 'swim', km: 1 }, { kind: 'run', km: 0.4 }, { kind: 'lift', kg: 5 }, { kind: 'lift', name: 'a', kg: '5' }, { kind: 'streak', days: -1 }])('does not know %j', (value) => expect(isTarget(value)).toBe(false))

const entry = (date: string, raw_text: string, more: Partial<LogEntry> = {}): LogEntry => ({ id: `${date}${raw_text}`, date, logged_at: '', raw_text, ...more })
const run = (date: string, metres: number, seconds: number) => entry(date, 'Run', { watch: { kind: 'running', metres, seconds } })
const check = (target: Target, entries: LogEntry[], since?: string) => checker({ entries, schedule: [], today: TODAY })(target, since)

it('offers the usual exercises, and those of the log and the program, as lifts or without weight', () => {
  const day = { exercises: [{ name: 'Dips', reps: '10', weight: 'bodyweight' }, { name: 'Row', distance: '1500 m' }, { name: 'Handstand', time: '0:30' }] } as ProgramDay
  const { lifts, bodyweight } = exerciseChoices([entry(TODAY, 'squats 3×5 95kg'), entry(TODAY, 'Pull-ups 3×5 10kg')], [day])
  expect(lifts).toEqual(['Bench press', 'Deadlift', 'Overhead press', 'Pull-ups', 'Squat'])
  expect(bodyweight).toEqual(['Dips', 'Handstand', 'Plank', 'Pull-ups', 'Push-ups'])
})

it('finds the first day a lift was reached', () => {
  const log = [entry('2026-12-28', 'Deadlift 3×3 190kg'), entry('2026-12-30', 'Deadlift 1×1 205kg'), entry('2026-12-29', 'deadlifts 1×1 200kg'), entry('2027-02-01', 'Deadlift 1×1 300kg'), entry('2026-12-20', 'Deadlift 1×0 220kg')]
  const lift = (kg: number, name = 'Deadlift'): Target => ({ kind: 'lift', name, kg })
  expect(check(lift(200), log)).toEqual({ reachedOn: '2026-12-29', text: 'Best so far: 205 kg, Wed 30th Dec', part: 1 })
  expect(check(lift(200), log, '2026-12-30').reachedOn).toBe('2026-12-30')
  // It starts again for someone who did it before.
  expect(check(lift(200), log, '2026-12-31')).toEqual({ part: 0, before: '200 kg, Tue 29th Dec' })
  expect(check(lift(410), log)).toEqual({ text: 'Best so far: 205 kg, Wed 30th Dec', part: 0.5 })
  expect(check(lift(100, 'Squat'), log)).toEqual({ part: 0 })
  // Without reps.
  expect(check(lift(100, 'Squat'), [entry(TODAY, '', { exercise: { name: 'Squat', weight: '100' } })]).reachedOn).toBe(TODAY)
})

it('counts one set, or one hold', () => {
  const log = [entry('2026-12-28', 'Pull-ups 5×8'), entry('2026-12-29', 'Plank 2:30')]
  expect(check({ kind: 'reps', name: 'Pull-ups', reps: 10 }, log)).toEqual({ text: 'Best so far: 8 reps, Mon 28th Dec', part: 0.8 })
  expect(check({ kind: 'hold', name: 'Plank', seconds: 150 }, log)).toMatchObject({ reachedOn: '2026-12-29', text: 'Best so far: 2:30, Tue 29th Dec' })
  expect(check({ kind: 'hold', name: 'Plank', seconds: 151 }, log).reachedOn).toBeUndefined()
  // The time is that of all sets together.
  const sets = (time: string) => entry(TODAY, '', { exercise: { name: 'Plank', sets: '3', time } })
  expect(check({ kind: 'hold', name: 'Plank', seconds: 180 }, [sets('3 min')])).toMatchObject({ text: 'Best so far: 1:00, Thu 31st Dec' })
  expect(check({ kind: 'hold', name: 'Plank', seconds: 123 }, [entry(TODAY, 'Plank 2:03')]).reachedOn).toBe(TODAY)
  for (const [reps, best] of [['20 in 60 sec', undefined], ['8 (RPE 9)', undefined], ['8, 9, 7', '9 reps'], ['10/10', '10 reps'], ['5–8', '5 reps']] as const) {
    const { text } = check({ kind: 'reps', name: 'Lunge', reps: 50 }, [entry(TODAY, '', { exercise: { name: 'Lunges', reps } })])
    expect(text).toBe(best && `Best so far: ${best}, Thu 31st Dec`)
  }
})

it('takes runs from the watch, also when they stop a little short', () => {
  const log = [run('2026-12-21', 4000, 1100), run('2026-12-22', 4980, 1510), run('2026-12-24', 10_000, 2950)]
  expect(check({ kind: 'run', km: 5 }, log).reachedOn).toBe('2026-12-22')
  // Ten kilometres at a pace that is fast enough for five.
  expect(check({ kind: 'run', km: 5, seconds: 1500 }, log)).toMatchObject({ reachedOn: '2026-12-24', text: 'Best so far: 24:35, Thu 24th Dec' })
  expect(check({ kind: 'run', km: 5, seconds: 1440 }, log).reachedOn).toBeUndefined()
  // A pace, not the time of the whole run. The distance still counts, as it does without any time.
  for (const text of ['Run 10 km at 5:00/km', 'Run 10 km']) {
    expect(check({ kind: 'run', km: 5, seconds: 1500 }, [entry(TODAY, text)])).toEqual({ part: 0 })
    expect(check({ kind: 'run', km: 10 }, [entry(TODAY, text)]).reachedOn).toBe(TODAY)
  }
})

it('counts days in a row', () => {
  const log = ['2026-12-26', '2026-12-28', '2026-12-29', '2026-12-30'].map((date) => entry(date, 'Done', { minimum: true }))
  expect(check({ kind: 'streak', days: 3 }, log).reachedOn).toBe('2026-12-30')
  expect(check({ kind: 'streak', days: 4 }, log)).toEqual({ text: 'Now: 3 days', part: 0.75 })
})

it('counts weighted pull-ups for a goal of pull-ups', () => {
  const weighted = [entry(TODAY, 'Weighted Pull-up 3×5 20kg')]
  expect(check({ kind: 'lift', name: 'Pull-ups', kg: 20 }, weighted).reachedOn).toBe(TODAY)
  expect(check({ kind: 'reps', name: 'Pull-ups', reps: 5 }, weighted).reachedOn).toBe(TODAY)
  expect(check({ kind: 'reps', name: 'Push-ups', reps: 5 }, weighted).reachedOn).toBeUndefined()
})
