import { expect, it } from 'vitest'
import type { Night } from '../log/log'
import { addDays } from '../program/program'
import { hoursText, pulseSource, recoveryOn, usualBefore, wholeNights } from './usual'

const night = (more: Partial<Night> = {}): Night => ({ asleep: 400, from: '', to: '', pulse: 50, ...more })
/** The nights before 30 December, latest first. */
const before = (...list: Night[]) => new Map(list.map((item, index) => [addDays('2026-12-30', -1 - index), item]))
const week = Array.from({ length: 7 }, () => night())

it('needs a week of nights to know what is usual', () => {
  expect(usualBefore(before(...week.slice(1)), '2026-12-30', 'asleep')).toBeUndefined()
  expect(usualBefore(before(...week), '2026-12-30', 'asleep')).toEqual({ low: 370, high: 430 })
  expect(usualBefore(before(...week, night({ asleep: 200 })), '2026-12-30', 'asleep')!.low).toBeCloseTo(375 - 1.5 * 66.1, 0)
})

it('counts the signs of tiredness, each on its own side', () => {
  const on = (last: Night, list = week) => recoveryOn(before(...list).set('2026-12-30', last), '2026-12-30')
  expect(on(night())!.signs).toBe(0)
  // More sleep and a calmer heart are not signs.
  expect(on(night({ asleep: 600, pulse: 40 }))!.signs).toBe(0)
  expect(on(night({ asleep: 300, pulse: 56 }))!).toMatchObject({ signs: 2, asleep: { isSign: true }, pulse: { value: 56, isSign: true } })
  const [first] = [on(night(), [])!]
  expect([first.signs, first.asleep.value]).toEqual([undefined, 400])
  expect(recoveryOn(new Map(), '2026-12-30')).toBeUndefined()
})

it('never compares the own reading with the one of the watch', () => {
  const nights = before(...week.map(({ pulse: _, ...rest }) => ({ ...rest, resting: 45 }))).set('2026-12-30', night({ pulse: 55, resting: 46 }))
  expect(pulseSource(nights)).toBe('resting')
  expect(recoveryOn(nights, '2026-12-30')!.pulse).toMatchObject({ value: 46, isSign: false })
})

it('leaves out days with only a nap', () => {
  expect(wholeNights(before(night(), night({ asleep: 25 }))).size).toBe(1)
  expect(recoveryOn(before(...week).set('2026-12-30', night({ asleep: 170 })), '2026-12-30')).toEqual({ asleep: { value: 170, isSign: false }, isShort: true })
})

it('writes hours as they are said', () => {
  expect([45, 60, 372.4].map(hoursText)).toEqual(['45 min', '1 h', '6 h 12 min'])
})
