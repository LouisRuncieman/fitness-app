import { expect, it } from 'vitest'
import { joined, lowestPulse, nightFrom, type Sleep } from './night'

const at = (time: string) => Date.parse(`2026-12-${time}:00Z`)
const span = (from: string, to: string) => ({ from: at(from), to: at(to) })
const beats = (from: string, count: number, bpm: number, every = 60) => Array.from({ length: count }, (_, index) => ({ time: at(from) + index * every * 1000, bpm }))

it('joins sleep that overlaps', () => {
  expect(joined([span('30T02:00', '30T04:00'), span('30T01:00', '30T03:00'), span('30T05:00', '30T05:00')])).toEqual([span('30T01:00', '30T04:00')])
})

it('adds up a broken night without the time awake', () => {
  const stages = [
    { ...span('29T23:00', '30T01:00'), stage: 'light' },
    { ...span('30T01:00', '30T02:00'), stage: 'awake' },
    { ...span('30T02:00', '30T03:30'), stage: 'deep' },
  ]
  const night: Sleep = { ...span('29T23:00', '30T03:30'), stages }
  const later: Sleep = { ...span('30T05:00', '30T06:00'), stages: [] }
  // The same night twice counts once.
  expect(nightFrom([night, night, later], [])).toEqual({
    asleep: 120 + 90 + 60, awake: 60, deep: 90, rem: 0, from: '2026-12-29T23:00:00.000Z', to: '2026-12-30T06:00:00.000Z',
  })
})

it('finds the calmest half hour, not one strange reading', () => {
  const night = [span('30T00:00', '30T03:00')]
  const readings = [...beats('30T00:00', 60, 60), ...beats('30T01:00', 40, 50), ...beats('30T01:40', 80, 58), { time: at('30T02:30'), bpm: 25 }]
  expect(lowestPulse(readings, night)).toBe(50)
  // Awake, or too few.
  expect(lowestPulse(beats('30T04:00', 60, 40), night)).toBeUndefined()
  expect(lowestPulse(beats('30T00:00', 3, 40), night)).toBeUndefined()
})
