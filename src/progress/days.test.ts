import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import { addDays, type ProgramDay } from '../program/program'
import { byWeekday, loads, loadStatus, rpeOf, rpeSoFar, minutesByEffort, minutesByType, planKept, streaks, toWeeks, trainedDays, type TrainedDay } from './days'
import { scaleFor } from './scale'

const entry = (date: string, more: Partial<LogEntry>): LogEntry => ({ id: `${date}${JSON.stringify(more)}`, date, logged_at: '', raw_text: '', ...more })
const plan = (date: string, type: ProgramDay['type']): ProgramDay => ({ date, session: type, goal: '', minimum: '', type, effort: 1, exercises: [] })
const watch = (kind: string, minutes: number) => ({ kind, seconds: minutes * 60 })

it('measures every day since the first', () => {
  const entries = [
    // The RPE of the lifts says how hard the gym session was, and nothing about the run.
    entry('2026-12-28', { watch: watch('strengthTraining', 30) }),
    entry('2026-12-28', { exercise: { name: 'Squat', sets: '3', reps: '5', weight: '90', rpe: '7' } }),
    entry('2026-12-28', { exercise: { name: 'Bench', sets: '3', reps: '5', weight: '60', rpe: '8' } }),
    entry('2026-12-28', { watch: watch('running', 10) }),
    entry('2026-12-30', { minimum: true }),
    entry('2026-12-31', { watch: watch('running', 5), exercise: { name: '', rpe: '3' } }),
  ]
  const schedule = [plan('2026-12-28', 'powerlifting'), plan('2026-12-29', 'running'), plan('2026-12-30', 'yoga'), plan('2026-12-31', 'running')]
  const days = trainedDays(entries, schedule, '2026-12-31', 15)
  expect(days.map(({ minutes, load, done }) => [minutes, load, done])).toEqual([
    [40, undefined, true],
    [0, 0, false],
    [15, undefined, true],
    [5, 15, false],
  ])
  expect(minutesByType(days)).toEqual([{ type: 'powerlifting', minutes: 30 }, { type: 'running', minutes: 15 }, { type: 'yoga', minutes: 15 }])
  expect(minutesByEffort(days)).toEqual([5, 0, 30])
  // Today's run can still be done.
  expect(planKept(days)).toEqual([{ type: 'powerlifting', planned: 1, done: 1, full: 0 }, { type: 'running', planned: 1, done: 0, full: 0 }, { type: 'yoga', planned: 1, done: 1, full: 0 }])
  expect(byWeekday(days)).toEqual([40, 0, 15, 5, undefined, undefined, undefined])
})

it('tells the whole program from the minimum', () => {
  const lifting = { ...plan('2026-12-28', 'powerlifting'), exercises: [{ name: 'Squat', reps: '5' }, { name: 'Plank' }] }
  const squat = entry('2026-12-28', { exercise: { name: 'Squat', reps: '5' } })
  const plank = entry('2026-12-28', { exercise: { name: 'Plank' } })
  const day = (...entries: LogEntry[]) => trainedDays(entries, [lifting], '2026-12-28', 15)[0]!
  expect(day(squat)).toMatchObject({ asPlanned: true, inFull: false })
  expect(day(squat, plank)).toMatchObject({ asPlanned: true, inFull: true })
  // The tick counts for the whole session, and says nothing about how hard it was.
  expect(day(squat, entry('2026-12-28', { program: true }))).toMatchObject({ inFull: true, minutes: 15, load: undefined })
  // A short workout from the watch does not take the minimum away again.
  expect(day(entry('2026-12-28', { program: true }), entry('2026-12-28', { watch: watch('strengthTraining', 12) }))).toMatchObject({ done: true, inFull: true, minutes: 15 })
  // Without exercises in the plan, only the tick can tell.
  expect(trainedDays([squat], [plan('2026-12-28', 'powerlifting')], '2026-12-28', 15)[0]!.inFull).toBe(false)
})

it('reads the effort as it is typed', () => {
  const read = (rpe: string) => rpeOf(entry('2026-12-28', { exercise: { name: 'x', rpe } }))
  expect(['7', '7,5', '6–7', '8/10', '75', 'hard'].map(read)).toEqual([7, 7.5, 6.5, 8, undefined, undefined])
  expect(rpeOf(entry('2026-12-28', { raw_text: 'Squat 3×5 95kg RPE 8' }))).toBe(8)
})

it('puts the RPE of the whole session before that of its parts', () => {
  const entries = [entry('2026-12-28', { watch: watch('strengthTraining', 30) }), entry('2026-12-28', { exercise: { name: 'Squat', reps: '5', rpe: '9' } })]
  const load = (efforts?: Map<string, number>) => trainedDays(entries, [], '2026-12-28', 15, efforts)[0]!.load
  expect([load(), load(new Map([['2026-12-28', 6]])), load(new Map([['2026-12-27', 6]]))]).toEqual([270, 180, 270])
})

it('shows the RPE that it uses', () => {
  const lift = entry('2026-12-28', { exercise: { name: 'Squat', reps: '5', rpe: '6' } })
  const whole = entry('2026-12-28', { summary: true, exercise: { name: 'Workout', time: '30', rpe: '8' } })
  expect([rpeSoFar([lift, whole]).whole, trainedDays([lift, whole], [], '2026-12-28', 15)[0]!.load]).toEqual([8, 240])
  const run = entry('2026-12-28', { watch: watch('running', 30) })
  expect([rpeSoFar([lift, run]).exercises, trainedDays([lift, run], [], '2026-12-28', 15)[0]!.load]).toEqual([undefined, undefined])
  const gym = entry('2026-12-28', { watch: watch('strengthTraining', 30) })
  expect(rpeSoFar([lift, gym]).exercises).toBe(6)
  expect([rpeSoFar([lift, gym, run]).exercises, trainedDays([lift, gym, run], [], '2026-12-28', 15)[0]!.load]).toEqual([undefined, undefined])
})

it('does not take one timed exercise for the whole session', () => {
  const squat = entry('2026-12-28', { exercise: { name: 'Squat', sets: '5', reps: '5' } })
  const plank = entry('2026-12-28', { exercise: { name: 'Plank', time: '1:00' } })
  const measure = (...entries: LogEntry[]) => {
    const [day] = trainedDays(entries, [plan('2026-12-28', 'powerlifting')], '2026-12-28', 15)
    return [day!.minutes, day!.load, day!.types]
  }
  expect(measure(squat, plank)).toEqual([15, undefined, { powerlifting: 15 }])
  expect(measure(plank)).toEqual([1, undefined, { powerlifting: 1 }])
  // The watch only saw a part of it.
  expect(measure(entry('2026-12-28', { minimum: true }), entry('2026-12-28', { watch: watch('running', 5) }))).toEqual([15, undefined, { running: 5, powerlifting: 10 }])
})

const day = (index: number, more: Partial<TrainedDay> = {}): TrainedDay => ({ date: addDays('2026-12-30', index), minutes: 20, done: true, load: 100, efforts: [], types: {}, asPlanned: false, inFull: false, ...more })

it('counts days in a row', () => {
  const list = [1, 1, 1, 0, 1, 1, 0].map((done, index) => day(index, { done: done === 1 }))
  expect(streaks(list)).toEqual({ current: 2, best: 3 })
  expect(streaks([...list, day(7, { done: false })])).toEqual({ current: 0, best: 3 })
  expect(streaks([])).toEqual({ current: 0, best: 0 })
})

it('starts weeks on Monday', () => {
  expect(toWeeks(Array.from({ length: 8 }, (_, index) => day(index))).map(({ from, to }) => [from, to])).toEqual([
    ['2026-12-30', '2027-01-03'],
    ['2027-01-04', '2027-01-06'],
  ])
})

it('compares the last seven days with those before them', () => {
  const all = loads(Array.from({ length: 21 }, (_, index) => day(index, { load: index < 14 ? 100 : 200 })))
  expect(all[0]).toEqual({ date: '2027-01-05', load: 700 })
  expect(all[13]!.usual).toBeUndefined()
  expect(all[14]!.load).toBe(1400)
  expect(all[14]!.usual!.low).toBeCloseTo(560)
  expect(all[14]!.usual!.high).toBeCloseTo(910)
})

it('leaves out days without an RPE, and says nothing when most have none', () => {
  const week = (...values: (number | undefined)[]) => loads(values.map((load, index) => day(index, { load })))[0]!.load
  expect(week(300, undefined, 0, 300, 0, undefined, 100)).toBe(140 * 7)
  expect(week(300, undefined, 0, 300, undefined, undefined, 100)).toBeUndefined()
  const month = loads(Array.from({ length: 22 }, (_, index) => day(index, { load: index % 14 === 3 ? undefined : 100 })))
  expect([month[14]!.usual, month[15]!.usual!.low]).toEqual([undefined, expect.closeTo(560)])
})

it('puts round numbers around the values', () => {
  expect(scaleFor([5, 31], true).ticks).toEqual([0, 20, 40])
  expect(scaleFor([105, 80], true).ticks).toEqual([0, 100, 200])
  expect(scaleFor([101, 119], false).ticks).toEqual([100, 110, 120])
  expect(scaleFor([330, 342], false, [5, 10, 15, 30, 60, 120]).ticks).toEqual([330, 340, 350])
  expect(scaleFor([330], false, [5, 10, 15, 30, 60]).ticks).toEqual([330, 335, 340])
  expect(scaleFor([0, 0], true).ticks).toEqual([0, 1, 2])
  for (const values of [[0], [0.001], [99999]]) expect(scaleFor(values, true).high).toBeGreaterThan(0)
})

it('does not make up a session without an RPE from thirds of a minute', () => {
  const runs = [2, 869, 29].map((seconds) => entry('2026-12-28', { id: String(seconds), watch: { kind: 'running', seconds }, exercise: { name: '', rpe: '5' } }))
  const [day] = trainedDays(runs, [], '2026-12-28', 15)
  expect(day!.load).toBeCloseTo(75)
  expect(day!.efforts).toHaveLength(3)
})

it.each([
  ['more', 200, undefined],
  ['less', 50, undefined],
  ['usual', 100, undefined],
  // The last week is not known, so the newest load that is known counts, not zero.
  ['usual', 100, 7],
])('says that a load is %s', (status, load, unknown = 0) => {
  const days = Array.from({ length: 40 + unknown }, (_, index) => day(index, { load: index >= 40 ? undefined : index < 33 ? 100 : load }))
  expect(loadStatus(loads(days))).toBe(status)
})

it('compares with the four weeks before, and nothing earlier', () => {
  const days = Array.from({ length: 60 }, (_, index) => day(index, { load: index < 25 ? 1000 : 100 }))
  expect(loads(days).at(-1)!.usual).toEqual({ low: 560, high: 910 })
})
