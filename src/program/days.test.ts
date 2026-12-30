import { describe, expect, it } from 'vitest'
import { swipeStep } from '../swipe'
import { program } from './bundled'
import { listDays } from './days'
import { addDays } from './program'

const entry = (date: string, raw_text: string) => ({ id: raw_text, date, logged_at: '', raw_text })

describe('listDays', () => {
  it('shows every program day with what was logged on it', () => {
    const rows = listDays(program, [entry('2026-12-30', 'Run'), entry('2026-12-30', 'Plank')], '2026-12-31')
    expect(rows.map(({ date }) => date)).toEqual(program.map(({ date }) => date))
    expect(rows[1]).toMatchObject({ plan: { session: 'Easy run' }, entries: [{ raw_text: 'Run' }, { raw_text: 'Plank' }] })
    expect(rows[2]!.entries).toEqual([])
  })

  it('leaves out no day between the first and the last', () => {
    const rows = listDays(program, [entry('2026-12-20', 'Gym')], '2027-02-01')
    expect(rows).toHaveLength(44)
    expect(rows[1]).toEqual({ date: '2026-12-21', entries: [] })
    expect(rows[0]).toEqual({ date: '2026-12-20', entries: [entry('2026-12-20', 'Gym')] })
    expect(rows.at(-1)).toEqual({ date: '2027-02-01', entries: [] })
  })
})

it('addDays crosses months, years and clock changes', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  expect(addDays('2027-03-27', 2)).toBe('2027-03-29')
})

it('swipeStep tells swipes from scrolling and taps', () => {
  expect([swipeStep(-100, 10), swipeStep(100, -10)]).toEqual([1, -1])
  expect([swipeStep(-100, 80), swipeStep(-30, 0), swipeStep(0, 0)]).toEqual([0, 0, 0])
})
