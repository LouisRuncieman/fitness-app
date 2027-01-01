import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import { TRAINING_TYPES, type ProgramDay } from '../program/program'
import { blendOf, counts, dayActivity, typesOf } from './activity'

const plan: ProgramDay = { date: '', session: 'Squat', goal: '', minimum: '', type: 'powerlifting', exercises: [] }
const typed = (raw_text: string, more: Partial<LogEntry> = {}): LogEntry => ({ id: raw_text, date: '', logged_at: '', raw_text, ...more })
const watch = (kind: string) => typed(kind, { watch: { kind, seconds: 1200 } })
const names = (day: ReturnType<typeof dayActivity>) => [day.main?.label, ...day.extras.map(({ label }) => label)]

it('names a day without a plan after what was done', () => {
  expect(names(dayActivity(undefined, [], true))).toEqual([undefined])
  expect(names(dayActivity(undefined, [watch('running')], true))).toEqual(['Run'])
  expect(names(dayActivity(undefined, [typed('Squat 3×5'), watch('strengthTraining'), typed('Easy run 5km')], true))).toEqual(['Strength', 'Run'])
})

it('takes a workout without a name for the planned one', () => {
  const byHand = typed('Workout 40 min', { summary: true })
  expect(names(dayActivity(plan, [byHand], true))).toEqual(['Squat'])
  expect(names(dayActivity(undefined, [byHand], true))).toEqual(['Workout'])
})

it('adds what was done besides the plan', () => {
  expect(names(dayActivity(plan, [typed('Squat 3×5'), watch('running'), watch('running')], true))).toEqual(['Squat', 'Run'])
  expect(names(dayActivity(plan, [typed('15-minute minimum done', { minimum: true }), watch('yoga')], true))).toEqual(['Squat', 'Yoga'])
  expect(names(dayActivity({ ...plan, session: 'Easy run', type: 'running' }, [watch('running')], true))).toEqual(['Easy run'])
})

it.each(['5k 28 min', 'Treadmill 20 min', 'Jogging 3km', 'Ran 5k', 'Strides', 'Felt good, 20 min'])('takes "%s" on a run day for the run', (text) => {
  const run: ProgramDay = { ...plan, session: 'Easy run', type: 'running' }
  expect(names(dayActivity(run, [typed(text)], true))).toEqual(['Easy run'])
  expect(names(dayActivity(run, [typed('Squat 3×5'), typed(text)], true))).toEqual(['Easy run', 'Gym'])
})

it('takes a line that starts with a distance for a run, unless it names another sport', () => {
  const nameOf = (text: string) => names(dayActivity(plan, [typed(text)], true))
  for (const text of ['5km 28 min', '5 km 28:30', '5k easy', '5k tempo 25 min']) expect(nameOf(text)).toEqual(['Run'])
  for (const text of ['5k row 20 min', '5km row', '2 km rowing 8:00', '5 km bike']) expect(nameOf(text)).toEqual(['Squat'])
})

it('replaces the plan only once the day is over', () => {
  expect(dayActivity(plan, [watch('running')], true)).toMatchObject({ main: { label: 'Run', type: 'running' }, replaced: true })
  expect(names(dayActivity(plan, [watch('running')], false))).toEqual(['Squat', 'Run'])
  expect(names(dayActivity(plan, [], true))).toEqual(['Squat'])
})

it('every kind that counts has a known colour', () => {
  for (const { type } of Object.values(counts)) expect(TRAINING_TYPES).toContain(type)
})

it('runs the colours of a day’s types into each other, always in one order', () => {
  const run = { label: 'Run', type: 'running' as const }
  const gym = { label: 'Gym', type: 'powerlifting' as const }
  const yoga = { label: 'Yoga', type: 'yoga' as const }
  const types = typesOf({ main: gym, extras: [yoga, run] })
  expect(types).toEqual(['running', 'powerlifting', 'yoga'])
  expect(typesOf({ main: run, extras: [yoga, gym] })).toEqual(types)
  const named = [...blendOf(types)!.matchAll(/var\(--(\w+)\)/g)].map(([, name]) => name)
  expect([named[0], named.at(-1)]).toEqual(['running', 'yoga'])
  expect(blendOf(['powerlifting'])).toBeUndefined()
})
