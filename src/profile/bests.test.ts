// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { createEntry } from '../log/log'
import { liftBests, bestsByDay, withBests } from './bests'
import { decodeProfile, type Profile } from './profile'

const TODAY = '2027-01-02'
const lift = (name: string, weight: string, date: string) => createEntry(`${name}-${weight}-${date}`, date, new Date(`${date}T10:00:00Z`), { name, sets: '3', reps: '5', weight })
const empty = decodeProfile('{}')!
const log = [lift('Back Squat', '100', '2026-12-01'), lift('Back Squat', '110', '2026-12-20'), lift('Front Squat', '70', '2026-12-20')]
const squat = (profile: Profile, entries = log) => liftBests(entries, profile)[0]!.best

it('fills in the bests from the log', () => {
  expect(squat(empty)).toEqual({ value: 110, date: '2026-12-20' })
  expect(liftBests(log, empty).slice(4)).toMatchObject([{ name: 'Front Squat', best: { value: 70 } }])
  expect(withBests(empty, log, new Set()).squatKg).toBe('110')
})

it('keeps a typed figure until something logged after it beats it', () => {
  const profile = { ...empty, squatKg: '105', bestsAt: { squatKg: '2026-12-25T00:00:00.000Z' } }
  expect(squat(profile)).toEqual({ value: 105 })
  expect(squat(profile, [...log, lift('Back Squat', '107.5', '2026-12-30')])).toEqual({ value: 107.5, date: '2026-12-30' })
})

it('counts a first time, and tells it apart from beating something', () => {
  const today = [lift('Back Squat', '112.5', TODAY), lift('Front Squat', '60', TODAY), lift('Deadlift', '140', TODAY)]
  expect(bestsByDay([...log, ...today], new Set(), empty).get(TODAY)?.map(({ name, first }) => [name, first])).toEqual([['Squat 112.5 kg', false], ['Deadlift 140 kg', true]])
  expect(bestsByDay([...log, ...today], new Set(), { ...empty, squatKg: '120' }).get(TODAY)?.map(({ name }) => name)).toEqual(['Squat 5×112.5 kg', 'Deadlift 140 kg'])
})

it('finds the bests of every day, each against the days before it', () => {
  const entries = [lift('Squat', '120', '2026-12-28'), lift('Squat', '115', '2026-12-29'), ...log, lift('Squat', '90', '2026-11-01')]
  const days = bestsByDay(entries, new Set(), empty)
  expect([...days].map(([date, bests]) => [date, ...bests.map(({ name }) => name)]).sort()).toEqual([
    ['2026-11-01', 'Squat 90 kg'],
    ['2026-12-01', 'Squat 100 kg'],
    ['2026-12-20', 'Squat 110 kg', 'Front Squat 70 kg'],
    ['2026-12-28', 'Squat 120 kg'],
  ])
})

it('marks no old day that stayed under a typed figure, and the first one over it', () => {
  const profile = { ...empty, squatKg: '115', bestsAt: { squatKg: '2026-12-25T00:00:00.000Z' } }
  const entries = [...log, lift('Squat', '112', '2026-12-27'), lift('Squat', '117', '2026-12-28')]
  const weights = [...bestsByDay(entries, new Set(), profile)].flatMap(([date, bests]) => bests.filter(({ name }) => name.startsWith('Squat') && !name.includes('×')).map(() => date))
  expect(weights).toEqual(['2026-12-28'])
})

it('takes each line in turn, by its weight and by the most moved in one set', () => {
  const line = (weight: string, reps: string, sets = '1') => {
    const entry = lift('Snatch', weight, TODAY)
    return { ...entry, id: `${sets}x${reps}x${weight}`, exercise: { ...entry.exercise!, reps, sets } }
  }
  const done = [line('20', '1'), line('30', '1'), line('20', '3'), line('60', '1'), line('20', '5', '3'), line('20', '5')]
  const bests = bestsByDay(done, new Set(), empty).get(TODAY)!
  // Five at 20 moves more than three at 20 did, and doing it three times over adds nothing.
  expect(bests.map(({ name, lines }) => [name, lines])).toEqual([['Snatch 60 kg', ['1x1x20', '1x1x30', '1x1x60']], ['Snatch 5×20 kg', ['3x5x20']]])
})

it('keeps the medal of every line that earned one', () => {
  const line = (weight: string, reps: string) => ({ ...lift('Snatch', weight, TODAY), id: `${reps}x${weight}`, exercise: { name: 'Snatch', sets: '1', reps, weight } })
  const bests = bestsByDay([line('20', '5'), line('20', '8'), line('30', '8')], new Set(), empty).get(TODAY)!
  expect(bests.map(({ name, lines }) => [name, [...lines].sort()])).toEqual([['Snatch 30 kg', ['5x20', '8x20', '8x30']]])
})

it('goes through years of logs at once', () => {
  const many = Array.from({ length: 12000 }, (_, i) => lift(['Squat', 'Deadlift', 'Front Squat'][i % 3]!, String(60 + (i % 90)), new Date(Date.UTC(2020, 0, 1 + Math.floor(i / 6))).toISOString().slice(0, 10)))
  const start = performance.now()
  expect(bestsByDay(many, new Set(), empty).size).toBeGreaterThan(5)
  expect(performance.now() - start).toBeLessThan(3000)
})

it('gives a lift that is not one of the main ones no best', () => {
  const rows = [lift('Barbell Row', '70', TODAY)]
  expect([liftBests(rows, empty).slice(4), bestsByDay(rows, new Set(), empty).size]).toEqual([[], 0])
})

it('takes a pull-up with a weight for the weighted one, and knows other words for the main lifts', () => {
  const done = [lift('Pull-up', '10', TODAY), lift('Conventional Deadlift', '140', TODAY)]
  expect(bestsByDay(done, new Set(), empty).get(TODAY)!.map(({ name }) => name).sort()).toEqual(['Deadlift 140 kg', 'Weighted Pull-up 10 kg'])
})
