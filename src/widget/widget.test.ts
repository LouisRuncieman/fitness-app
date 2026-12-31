import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import { program } from '../program/bundled'
import { widgetData } from './widget'

const TODAY = '2026-12-30'
const entry = (id: string, more: Partial<LogEntry> = {}): LogEntry => ({ id, date: TODAY, logged_at: '', raw_text: id, ...more })

it('knows the plan from today on, and that nothing is done yet', () => {
  const { days, today } = widgetData(program, [entry('old', { date: '2026-12-29' })], TODAY)
  expect(days[0]).toEqual({
    date: TODAY,
    title: 'Easy run',
    type: 'running',
    label: 'Running · easy day',
    goal: '15–20 min relaxed conversational jog.',
    minimum: '15 min run at a pushing pace. No walking.',
  })
  expect(days[1]!.title).toBe('Upper + core')
  expect(days.at(-1)!.date).toBe('2027-01-23')
  expect(today).toMatchObject({ date: TODAY, done: 0, lines: [], stats: [] })
})

it('shows the longest workout of the day', () => {
  const short = entry('a', { watch: { kind: 'yoga', seconds: 300 } })
  const run = entry('b', { watch: { kind: 'running', seconds: 1651, metres: 5018, heartRate: 152 } })
  const { today } = widgetData(program, [short, run], TODAY)
  expect(today).toMatchObject({ done: 1, minutes: 32, title: 'Run' })
  expect(today.stats.map(({ value }) => value)).toEqual(['27:31', '5.02', '5:29', '152'])
})

it('lists what was typed when there is no whole workout', () => {
  const { today } = widgetData(program, [entry('Bench press 3×5 80kg'), entry('Plank')], TODAY)
  expect(today).toMatchObject({ done: 1, stats: [], lines: ['Bench press 3×5 80kg', 'Plank'] })
})

it('has nothing left to plan after the program', () => {
  expect(widgetData(program, [], '2027-02-01').days).toEqual([])
})
