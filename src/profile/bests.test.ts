// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { createEntry } from '../log/log'
import { liftBests, newBests, withBests } from './bests'
import { decodeProfile, type Profile } from './profile'

const TODAY = '2027-01-02'
const lift = (name: string, weight: string, date: string) => createEntry(`${name}-${weight}-${date}`, date, new Date(`${date}T10:00:00Z`), { name, sets: '3', reps: '5', weight })
const empty = decodeProfile('{}')!
const log = [lift('Back Squat', '100', '2026-12-01'), lift('Back Squat', '110', '2026-12-20'), lift('Barbell Row', '70', '2026-12-20')]
const squat = (profile: Profile, entries = log) => liftBests(entries, profile)[0]!.best

it('fills in the bests from the log', () => {
  expect(squat(empty)).toEqual({ value: 110, date: '2026-12-20' })
  expect(liftBests(log, empty).slice(4)).toMatchObject([{ name: 'Barbell Row', best: { value: 70 } }])
  expect(withBests(empty, log, new Set()).squatKg).toBe('110')
})

it('keeps a typed figure until something logged after it beats it', () => {
  const profile = { ...empty, squatKg: '105', bestsAt: { squatKg: '2026-12-25T00:00:00.000Z' } }
  expect(squat(profile)).toEqual({ value: 105 })
  expect(squat(profile, [...log, lift('Back Squat', '107.5', '2026-12-30')])).toEqual({ value: 107.5, date: '2026-12-30' })
})

it('celebrates only what beats an earlier best', () => {
  const today = [lift('Back Squat', '112.5', TODAY), lift('Barbell Row', '60', TODAY), lift('Deadlift', '140', TODAY)]
  expect(newBests([...log, ...today], new Set(), empty, TODAY).map(({ name }) => name)).toEqual(['Squat 112.5 kg'])
  expect(newBests([...log, ...today], new Set(), { ...empty, squatKg: '120' }, TODAY)).toEqual([])
})

it('keeps a best typed for pull-ups, now that those with a weight have their own name', () => {
  const profile = { ...empty, bests: { pullup: { kg: '30', at: '2026-12-25T00:00:00.000Z' } } }
  expect(liftBests([lift('Pull-up', '20', '2026-12-20')], profile).at(-1)).toMatchObject({ name: 'Weighted Pull-up', typed: '30', best: { value: 30 } })
})
