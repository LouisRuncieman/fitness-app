// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import type { LogContents, LogEntry } from '../log/log'
import { addDays } from '../program/program'
import HomeScreen from './HomeScreen.vue'

const TODAY = '2026-12-31'
/** Trained on each of the last 40 days, with an RPE up to so many days ago. */
const log = (unrated: number): LogContents => {
  const dates = Array.from({ length: 40 }, (_, i) => addDays(TODAY, -i))
  const entries = dates.map((date): LogEntry => ({ id: date, date, logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1800 } }))
  return { entries, efforts: new Map(dates.slice(unrated).map((date) => [date, 5])), nights: new Map(), plans: new Map(), seenIds: new Set(), unreadable: 0 } as unknown as LogContents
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
