// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import type { LogContents, LogEntry } from '../log/log'
import { loaded, profile } from '../profile/profile'
import { addDays } from '../program/program'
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
  expect(['Day streak', 'Last night', 'Training status', 'This week'].map((label) => card(label))).toEqual(['Day streak–', 'Last night–', 'Training status–', 'This week–'])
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

it('counts down to the next goal, or offers to set one', async () => {
  loaded.value = true
  expect(card('Next goal')).toContain('Set a goal')
  profile.value = { ...profile.value, targets: [{ id: 'a', title: 'Hyrox', isCompetition: true, date: '2027-01-10' }, { id: 'b', title: 'Muscle-up', isMain: true }] }
  expect(card('Next competition')).toBe('Next competitionHyroxSunday 10 January10days to go')
  expect(card('Main goal')).toBe('Main goalMuscle-up')
})
