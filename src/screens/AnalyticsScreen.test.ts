// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { decodeLog, encodeBody, encodeEntries, encodeNights, type LogEntry } from '../log/log'
import { addDays } from '../program/program'
import type { Category } from '../navigation'
import AnalyticsScreen from './AnalyticsScreen.vue'

const TODAY = '2026-12-31'
const run = (date: string, km: number, minutes: number, heartRate?: number): LogEntry => ({
  id: date, date, logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: minutes * 60, metres: km * 1000, ...(heartRate && { heartRate }) },
})
const squat: LogEntry = { id: 's', date: '2026-12-30', logged_at: '', raw_text: 'Squat', exercise: { name: 'Squat', sets: '3', reps: '5', weight: '100', rpe: '10' } }
const LOG = encodeEntries([run('2026-12-28', 5, 25, 150), run('2026-12-31', 3, 18), squat]) + encodeNights([['2026-12-31', { asleep: 420, from: '2026-12-30T22:00:00Z', to: '2026-12-31T06:00:00Z', pulse: 50 }]])
const open = (page: 'analytics' | Category, text = LOG) => mount(AnalyticsScreen, { props: { page, log: decodeLog(text), today: TODAY } })

it('gives an overview, and each card opens its own page', async () => {
  const wrapper = open('analytics')
  const cards = wrapper.findAll('button')
  const [, training, running, strength, recovery, records] = cards.map((card) => card.text())
  expect(training).toContain('this week')
  // 8 km in 43 minutes, and only the run that has a heart rate counts for that.
  expect(running).toContain('8.0 km')
  expect(running).toContain('5:23/km, 150 bpm')
  expect(strength).toContain('117 kg')
  expect(strength).toContain('3 sets')
  expect(recovery).toContain('7 h')
  expect(records).toContain('Squat')
  for (const card of cards) await card.trigger('click')
  expect(wrapper.emitted('show')).toEqual([['history'], ['training'], ['running'], ['strength'], ['recovery'], ['records']])
})

it('keeps each page to its own subject', () => {
  const titles = (page: Category) => open(page).text()
  expect(open('running').findAll('dd').map((value) => value.text())).toEqual(['8.0 km', '2', '5:23/km', '150 bpm'])
  expect(titles('running')).toContain('Pace')
  expect(titles('running')).not.toContain('Estimated max')
  expect(titles('strength')).toContain('Estimated max')
  expect(titles('training')).toContain('Where your time goes')
  expect(titles('training')).not.toContain('Pace')
})

it('says so when there is nothing yet, but shows sleep without a workout', () => {
  expect(open('analytics', '').text()).toContain('first workout')
  expect(open('strength', encodeEntries([run('2026-12-31', 3, 18)])).text()).toContain('No lifts')
  expect(open('recovery', encodeNights([['2026-12-31', { asleep: 420, from: '2026-12-30T22:00:00Z', to: '2026-12-31T06:00:00Z' }]])).text()).toContain('7 h of sleep')
})

it('adds what Garmin knows to the page it belongs to', () => {
  const text = LOG + encodeBody([['2026-12-31', { battery: 88, stress: 30, vo2Max: 51.3, load: 90, hrvStatus: 'balanced' }]])
  expect(open('running').text()).not.toContain('From Garmin')
  expect(open('running', text).text()).toContain('VO2 max')
  expect(open('training', text).text()).toContain('Garmin’s load each day')
  expect(open('recovery', text).text()).toMatch(/Balanced.*Body Battery.*Stress/s)
  expect(open('recovery', text).text()).not.toContain('Sleep score')
  expect(open('strength', text).text()).not.toContain('From Garmin')
})

it('adds up the load by week for a longer time, so the bars stay wide enough', async () => {
  const days = Array.from({ length: 60 }, (_, back): [string, { load: number }] => [addDays(TODAY, -back), { load: 10 }])
  const wrapper = open('training', LOG + encodeEntries([run('2026-10-01', 3, 18)]) + encodeBody(days))
  await wrapper.findAll('input[name=range]')[2]!.setValue()
  expect(wrapper.text()).toContain('Garmin’s load each week')
  // The headline is a whole week's. This one is Thursday, so four days so far.
  expect(wrapper.text()).toMatch(/Garmin’s load each week\s*70\s*average/)
  expect(wrapper.text()).toMatch(/This week so far\s*40/)
  await wrapper.findAll('input[name=range]')[0]!.setValue()
  expect(wrapper.text()).toContain('Garmin’s load each day')
  await wrapper.findAll('input[name=range]')[1]!.setValue()
})

it('opens the day of a tapped point that is one workout', async () => {
  // A date of another year has its year.
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`))
  const wrapper = open('running')
  const opener = () => wrapper.findAll('button').find((button) => button.text().startsWith('Open '))
  expect(opener()).toBeUndefined()
  await wrapper.find('[aria-label="Pace"]').trigger('keydown.left')
  expect(opener()!.text()).toBe('Open Mon 28th Dec')
  await opener()!.trigger('click')
  expect(wrapper.emitted('open')).toEqual([['2026-12-28']])
  vi.useRealTimers()
})
