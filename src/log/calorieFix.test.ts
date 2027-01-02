import { expect, it } from 'vitest'
import { asCalories, doubts, typedNumber, typedReadings } from './calorieFix'
import { createEntry } from './log'
import type { Exercise } from './exercise'

const entry = (id: string, exercise: Exercise, saved = '2027-01-01T10:00:00Z') => createEntry(id, '2027-01-01', new Date(saved), exercise)
const SINCE = { since: '2027-01-02T00:00:00Z', kept: [] }

it('reads back what was typed into a time', () => {
  expect(['45', '0:45', '2:00', '1:02:00', '45 sec'].map(typedNumber)).toEqual(['45', '45', '200', '10200', '45'])
})

it('gives both numbers where two would have made the same time', () => {
  expect(['0:45', '1:30', '2:10', '1:45'].map(typedReadings)).toEqual([['45'], ['130', '90'], ['210', '170'], ['145']])
})

it('asks only about a time on a cardio machine, saved before calories had a field', () => {
  const list = [
    entry('row', { name: 'Rowing Machine', time: '0:45' }),
    entry('bike', { name: 'Assault Bike', time: '2:00' }),
    entry('done', { name: 'Rowing Machine', time: '2:00', calories: '20' }),
    entry('far', { name: 'Rowing Machine', distance: '500 m' }),
    entry('plank', { name: 'Plank', time: '0:45' }),
    entry('run', { name: 'Treadmill Run', time: '20' }),
    entry('new', { name: 'Rowing Machine', time: '20' }, '2027-01-03T10:00:00Z'),
  ]
  expect(doubts(list, SINCE).map((doubt) => doubt.entry.id)).toEqual(['row', 'bike'])
  expect(doubts(list, { ...SINCE, kept: ['row'] }).map((doubt) => doubt.entry.id)).toEqual(['bike'])
})

it('turns the time into calories, and keeps what it said', () => {
  const fixed = asCalories(entry('row', { name: 'Rowing Machine', time: '0:45', distance: '500 m', rpe: '7' }), '45')
  expect(fixed.exercise).toEqual({ name: 'Rowing Machine', distance: '500 m', calories: '45', rpe: '7' })
  expect(fixed.raw_text).toBe('Rowing Machine 500 m 45 cal · RPE 7')
  expect(fixed.original_text).toBe('Rowing Machine 0:45 500 m · RPE 7')
})
