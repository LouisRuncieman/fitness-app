import { expect, it } from 'vitest'
import { createEntry } from './log'
import { renamed } from './rename'
import { asStored, inUsualUnit, measuresOf } from './units'

it('keeps machine distances in metres and runs in km', () => {
  expect(['5km', '2000', '500 m', '45 cal'].map((typed) => inUsualUnit('Rowing Machine', typed))).toEqual(['5000 m', '2000 m', '500 m', '45 cal'])
  expect(['800 m', '5', '400', '5 km'].map((typed) => inUsualUnit('Run', typed))).toEqual(['0.8 km', '5 km', '0.4 km', '5 km'])
  expect(inUsualUnit('Sandbag Carry', '30 m')).toBe('30 m')
  expect(createEntry('1', '2027-01-01', new Date(), { name: 'row', distance: '2k' }).raw_text).toBe('Rowing Machine 2000 m')
})

it('puts right what was logged before', () => {
  const old = { id: '1', date: '2027-01-01', logged_at: '', raw_text: '1100 skierg', exercise: { name: '1100 skierg' } }
  const [next] = renamed([old])
  expect(next).toMatchObject({ raw_text: 'Ski Erg 1100 m', original_text: '1100 skierg', exercise: { name: 'Ski Erg', distance: '1100 m' } })
  expect(renamed([next!])).toEqual([])
})

it('leaves alone what it cannot be sure of', () => {
  for (const name of ['20 min assault bike', '10 cal ski erg', '1 min ski erg', 'Ski Erg intervals 5', 'rower 5']) expect(asStored({ name }).distance).toBeUndefined()
  expect(['5', '20'].map((typed) => inUsualUnit('Stationary Bike', typed))).toEqual(['5', '20'])
  expect(inUsualUnit('Rowing Machine', '2,000 m')).toBe('2,000 m')
  expect([inUsualUnit('Sprint', '40'), inUsualUnit('Shuttle Run', '20 m'), inUsualUnit('Rowing sprint', '500 m')]).toEqual(['40', '20 m', '500 m'])
})

it('asks for a weight only where there is one', () => {
  expect(['Plank', 'Pull-up', 'Ring Dip', 'Weighted Pull-up', 'Assisted Pull-up', 'Squat', 'Sit-up'].map((name) => measuresOf(name).join())).toEqual(['time', 'reps', 'reps', 'reps,weight', 'reps,weight', 'reps,weight', 'reps,weight'])
})

it('keeps calories from the distance in their own field', () => {
  expect(asStored({ name: 'row', distance: '45 cal' })).toEqual({ name: 'Rowing Machine', calories: '45' })
  expect(asStored({ name: 'Rowing Machine', distance: '45 cal', calories: '30' })).toEqual({ name: 'Rowing Machine', distance: '45 cal', calories: '30' })
})
