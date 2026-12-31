import { expect, it } from 'vitest'
import { trainedWeeks } from './trained'

const entry = (date: string, seconds?: number) => ({ id: date, date, logged_at: '', raw_text: 'x', ...(seconds && { watch: { kind: 'running', seconds } }) })
const START = '2026-12-29' // A Tuesday.

it('counts days, and today only once it is done', () => {
  const summary = ({ done, total }: { done: number; total: number }) => [done, total]
  expect(summary(trainedWeeks([], START, START, 15))).toEqual([0, 0])
  expect(summary(trainedWeeks([entry(START), entry('2026-12-30', 300)], START, '2026-12-31', 15))).toEqual([1, 2])
  expect(summary(trainedWeeks([entry('2026-12-31', 900)], START, '2026-12-31', 15))).toEqual([1, 3])
})

it('shows whole weeks from the first day', () => {
  const { days } = trainedWeeks([entry(START), entry('2026-12-30', 300)], START, '2027-01-04', 15)
  expect(days).toHaveLength(14)
  expect(days.slice(0, 4).map(({ state }) => state)).toEqual(['outside', 'done', 'part', 'none'])
  expect(days.at(-1)).toEqual({ date: '2027-01-10', state: 'later' })
  expect(trainedWeeks([entry('2026-01-01')], START, '2027-01-04', 15).days).toHaveLength(35)
})
