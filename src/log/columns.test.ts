import { expect, it } from 'vitest'
import { columnsOf, textOf } from './columns'
import { createEntry } from './log'
import type { Exercise } from './exercise'

const shown = (exercise: Exercise, change: Partial<Parameters<typeof columnsOf>[2]> = {}, planned?: string) =>
  columnsOf([{ ...createEntry('a', '2026-12-31', new Date(), exercise), ...(planned && { planned }) }], [exercise], { isInRounds: false, isOdd: false, fixed: false, kept: {}, ...change }).map(({ label }) => label)

it('shows what an exercise is measured in', () => {
  expect(shown({ name: 'Squat' })).toEqual(['sets', 'reps', 'kg'])
  expect(shown({ name: 'Pull-up', reps: '5' })).toEqual(['sets', 'reps'])
  expect(shown({ name: 'Weighted Pull-up', weight: '20' })).toEqual(['sets', 'reps', '+ kg'])
  expect(shown({ name: 'Rowing Machine', distance: '500 m' })).toEqual(['distance', 'time', 'cal'])
  // All three are there on a cardio machine, whichever has a number, also once it is only read.
  for (const exercise of [{ name: 'Assault Bike' }, { name: 'Ski Erg', calories: '45' }, { name: 'Stair Climber', time: '5' }])
    for (const fixed of [false, true]) expect(shown(exercise, { fixed }).filter((label) => label !== 'sets')).toEqual(['distance', 'time', 'cal'])
  expect(shown({ name: 'Plank' })).toEqual(['sets', 'time'])
})

it('has no sets inside a circuit, and only what has a number once it is only read', () => {
  expect(shown({ name: 'Squat' }, { isInRounds: true })).toEqual(['reps', 'kg'])
  expect(shown({ name: 'Squat', reps: '5' }, { fixed: true })).toEqual(['sets', 'reps'])
})

it('keeps a column that was asked for', () => {
  expect(shown({ name: 'Squat' }, { kept: { a: ['time'] } })).toContain('time')
})

it('lets a number say its own unit beside words', () => {
  expect([textOf({ name: 'Squat', weight: '60' }, 'weight', 'weight'), textOf({ name: 'Squat', weight: '60' }, 'weight', 'kg')]).toEqual(['60 kg', '60'])
})
