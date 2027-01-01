import { expect, it } from 'vitest'
import { createEntry } from '../log/log'
import { liftsIn } from './lifts'

const entry = (name: string, weight?: string) => createEntry('1', '2027-01-01', new Date(), { name, sets: '3', reps: '5', ...(weight && { weight }) })

it('counts your own weight in the volume of pull-ups and dips, plus what was added', () => {
  const volume = (name: string, weight?: string) => liftsIn([entry(name, weight)], 80)[0]?.volume
  expect([volume('Pull-up'), volume('Pull-up', 'bodyweight'), volume('Dip', '10'), volume('Dip', '+10kg')]).toEqual([1200, 1200, 1350, 1350])
  expect(volume('Squat')).toBeUndefined()
  expect(liftsIn([entry('Pull-up')])).toEqual([])
})
