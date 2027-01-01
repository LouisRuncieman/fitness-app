import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import { trainedMonth } from './trained'

const START = '2026-12-29'
const entry = (date: string, seconds = 900): LogEntry => ({ id: date, date, logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds } })
const month = (entries: LogEntry[], today: string, of = today.slice(0, 7)) => trainedMonth(entries, START, today, of, 15)
const summary = ({ done, total }: ReturnType<typeof month>) => [done, total]

it('counts the days of a month, and today only once it is done', () => {
  expect(summary(month([], START))).toEqual([0, 0])
  expect(summary(month([entry(START), entry('2026-12-30', 300)], '2026-12-31'))).toEqual([1, 2])
  expect(summary(month([entry('2026-12-31')], '2026-12-31'))).toEqual([1, 3])
})

it('shows whole weeks, with only the days of that month', () => {
  const { days } = month([entry(START)], '2027-01-04', '2026-12')
  expect([days.length % 7, days[0]!.date, days.at(-1)!.date]).toEqual([0, '2026-11-30', '2027-01-03'])
  const state = (date: string) => days.find((day) => day.date === date)!.state
  expect([state('2026-12-28'), state(START), state('2026-12-30'), state('2027-01-01')]).toEqual(['outside', 'done', 'none', 'outside'])
})
