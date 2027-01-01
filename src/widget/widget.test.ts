import { expect, it } from 'vitest'
import { decodeLog, encodeBody, encodeEntries, encodeNights, type LogEntry } from '../log/log'
import { program } from '../program/bundled'
import { widgetData as dataOf } from './widget'

const TODAY = '2026-12-30'
const widgetData = (plan: typeof program, entries: LogEntry[], today: string) => dataOf(plan, decodeLog(encodeEntries(entries)), today)
const entry = (id: string, more: Partial<LogEntry> = {}): LogEntry => ({ id, date: TODAY, logged_at: '', raw_text: id, ...more })

it('knows the plan from today on, and that nothing is done yet', () => {
  const { days, logs } = widgetData(program, [entry('Squat 3×5', { date: '2026-12-29' })], TODAY)
  expect(days[1]).toEqual({
    date: TODAY,
    title: 'Easy run',
    type: 'running',
    label: 'Running · easy day',
    goal: '15–20 min relaxed conversational jog.',
  })
  expect(days[2]!.title).toBe('Upper + core')
  expect(days.at(-1)!.date).toBe('2027-01-23')
  expect(logs[1]).toMatchObject({ date: TODAY, done: 0, lines: [], stats: [] })
  expect(logs[0]).toMatchObject({ date: '2026-12-29', done: 1, title: 'Squat', lines: ['Squat 3×5'] })
})

it('shows the longest workout of the day', () => {
  const short = entry('a', { watch: { kind: 'yoga', seconds: 300 } })
  const run = entry('b', { watch: { kind: 'running', seconds: 1651, metres: 5018, heartRate: 152 } })
  const [, today] = widgetData(program, [short, run], TODAY).logs
  expect(today).toMatchObject({ done: 1, minutes: 32, title: 'Run', type: 'running' })
  expect(today!.stats.map(({ value }) => value)).toEqual(['27:31', '5.02', '5:29', '152'])
})

it('keeps the colour of the plan, unless something else was done', () => {
  const colour = (date: string, kind: string) =>
    widgetData(program, [entry('a', { date, watch: { kind, seconds: 1800 } })], date).logs[1]!.type
  // Upper + core is weight training, and Garmin calls it strength.
  expect(colour('2026-12-31', 'strengthTraining')).toBe('powerlifting')
  expect(colour('2026-12-31', 'running')).toBe('running')
  expect(colour('2027-02-01', 'strengthTraining')).toBe('powerlifting')
  // A run was planned, and the longest of the others gives both the title and the colour.
  const others = [600, 2400].map((seconds, i) => entry(`${i}`, { watch: { kind: i ? 'strengthTraining' : 'crossTraining', seconds } }))
  expect(widgetData(program, others, TODAY).logs[1]).toMatchObject({ title: 'Strength', type: 'powerlifting' })
})

it('lists what was typed when there is no whole workout', () => {
  const [, today] = widgetData(program, [entry('Bench press 3×5 80kg'), entry('Plank')], TODAY).logs
  expect(today).toMatchObject({ done: 1, stats: [], lines: ['Bench press 3×5 80kg', 'Plank'] })
})

it('has nothing left to plan after the program', () => {
  expect(widgetData(program, [], '2027-02-01').days).toEqual([])
})

it('gives the numbers of the other widgets', () => {
  const run = entry('b', { watch: { kind: 'running', seconds: 1651, metres: 5018, heartRate: 152 } })
  const text = encodeEntries([entry('Squat 3×5', { date: '2026-12-29' }), run]) + encodeNights([[TODAY, { asleep: 425, from: 'a', to: 'b' }]]) + encodeBody([[TODAY, { batteryNow: 64, batteryAt: new Date(`${TODAY}T18:05:00`).toISOString() }]])
  const { numbers } = dataOf(program, decodeLog(text), TODAY)
  expect(numbers).toMatchObject({ date: TODAY, streak: 2, isDone: true, sleep: '7:05', battery: { value: 64, at: '18:05' } })
  expect(numbers.week.slice(-2)).toMatchObject([{ date: '2026-12-29', done: true, type: 'powerlifting' }, { date: TODAY, done: true, minutes: 27, type: 'running' }])
  expect(numbers.cards.map(({ page }) => page)).toEqual(['training', 'running', 'strength', 'recovery', 'records'])
  expect(numbers.cards[1]).toMatchObject({ value: '5.0 km', line: 'last 4 weeks' })
  // Yesterday's sleep is not last night's.
  expect(dataOf(program, decodeLog(text), '2026-12-31').numbers).not.toHaveProperty('sleep')
})
