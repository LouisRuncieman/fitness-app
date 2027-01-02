// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished, vi } from 'vitest'
import type { LogContents, LogEntry } from '../log/log'
import { loaded, profile } from '../profile/profile'
import { program } from '../program/current'
import { addDays, type ProgramDay } from '../program/program'
import HomeScreen from './HomeScreen.vue'

const TODAY = '2026-12-31'
/** Trained on each of the last 40 days, with an RPE up to so many days ago. */
const log = (unrated: number): LogContents => {
  const dates = Array.from({ length: 40 }, (_, i) => addDays(TODAY, -i))
  const entries = dates.map((date): LogEntry => ({ id: date, date, logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1800 } }))
  return { entries, efforts: new Map(dates.slice(unrated).map((date) => [date, 5])), nights: new Map(), body: new Map(), plans: new Map(), seenIds: new Set(), unreadable: 0 } as unknown as LogContents
}
const card = (label: string, contents?: LogContents) =>
  mount(HomeScreen, { props: { today: TODAY, ...(contents && { log: contents }) } }).findAll('button').find((button) => button.text().includes(label))!.text()

it('only gives a training status that is about now', () => {
  expect(card('Training status', log(0))).toContain('Steady')
  expect(card('Training status', log(10))).toContain('Not rated')
})

it('claims nothing before the log has been read', () => {
  expect(['Day streak', 'Sleep', 'Training status', 'Time trained'].map((label) => card(label))).toEqual(['Day streak–', 'Sleep–', 'Training status–', 'Time trained–'])
})

it('shows what Garmin adds once there is something from today', () => {
  const contents = log(0)
  const labels = () => mount(HomeScreen, { props: { today: TODAY, log: contents } }).text()
  contents.body.set(addDays(TODAY, -1), { battery: 90 })
  expect(labels()).not.toContain('Body Battery')
  contents.body.set(TODAY, { battery: 88, batteryNow: 44, batteryAt: new Date(`${TODAY}T18:05:00`).toISOString(), vo2Max: 51 })
  contents.body.set(addDays(TODAY, -30), { vo2Max: 50.2 })
  expect(card('Body Battery', contents)).toContain('44out of 100 at 18:05, highest 88')
  expect(card('VO2 max', contents)).toContain('51up 0.8 from a month before')
  contents.body.delete(addDays(TODAY, -30))
  contents.body.set(addDays(TODAY, -100), { vo2Max: 40 })
  expect(card('VO2 max', contents)).not.toContain('up')
})

it('counts down to the next competition only, and shows how goals are going', async () => {
  // A date has its year once it is not this one, so the clock has to be the one the test means.
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`))
  onTestFinished(() => void vi.useRealTimers())
  loaded.value = true
  const contents = { ...log(0), entries: [{ id: 'a', date: TODAY, logged_at: '', raw_text: 'Deadlift 1×1 150kg' }] }
  expect(card('Goals', contents)).toContain('Set a goal')
  const comp = { isCompetition: true as const }
  profile.value = {
    ...profile.value,
    targets: [{ id: 'b', title: 'Later', date: '2027-02-10', ...comp }, { id: 'a', title: 'Hyrox', date: '2027-01-10', ...comp }, { id: 'c', title: 'Deadlift 200 kg', target: { kind: 'lift', name: 'Deadlift', kg: 200 } }, { id: 'd', title: 'Deadlift 140 kg', target: { kind: 'lift', name: 'Deadlift', kg: 140 } }, { id: 'e', title: 'Touch my toes' }],
  }
  expect(card('Upcoming competition', contents)).toBe('Upcoming competitionHyroxSun 10th Jan 202710days to go')
  // The one that was reached is gone.
  expect(card('Goals', contents)).toBe('GoalsDeadlift 200 kgTouch my toes')
})

it('sums today up in a line, and shows tomorrow right below it', () => {
  program.value = [
    { date: TODAY, session: 'Easy run', type: 'running', goal: '', minimum: '', exercises: [{ name: 'Plank', time: '1:00' }] },
    { date: addDays(TODAY, 1), session: 'Upper + core', type: 'calisthenics', goal: '', minimum: '', exercises: [] },
  ] as unknown as ProgramDay[]
  const run: LogEntry = { id: 'a', date: TODAY, logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1651, metres: 5020, heartRate: 152 } }
  const cards = (...entries: LogEntry[]) => mount(HomeScreen, { props: { today: TODAY, log: { ...log(0), entries } } }).findAll('button').map((button) => button.text())
  expect(cards()[0]).toBe('Today, Thu 31st DecrunningEasy runNot done yet')
  const [today, tomorrow] = cards(run)
  expect(today).toMatch(/Easy runMinimum done ?Garmin$/)
  expect(cards({ ...run, watch: { kind: 'running', seconds: 480 } })[0]).toMatch(/Easy run8 min ?Garmin$/)
  // Something else than planned.
  expect(cards({ ...run, watch: { kind: 'yoga', seconds: 1200 } })[0]).toContain('yogaYogaMinimum done')
  expect(tomorrow).toContain('Upper + core')
  expect(cards(run, { id: 'b', date: TODAY, logged_at: '', raw_text: 'Plank 1:00', exercise: { name: 'Plank', time: '1:00' } })[0]).toMatch(/Done ?Garmin$/)
})

it('marks the numbers of a finished day as from Garmin, unless typed in', () => {
  const marked = (entry: Partial<LogEntry>) => {
    const entries = [{ id: 'a', date: TODAY, logged_at: '', raw_text: 'Run', ...entry }]
    return mount(HomeScreen, { props: { today: TODAY, log: { ...log(0), entries } } }).find('.garmin-mark').exists()
  }
  expect(marked({ watch: { kind: 'running', seconds: 1800 } })).toBe(true)
  expect(marked({ summary: true, exercise: { name: 'Run', time: '30' } })).toBe(false)
})
