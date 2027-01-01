// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import DayCard from './DayCard.vue'

const TODAY = '2026-12-31'
const run = (seconds: number): LogEntry => ({ id: 'a', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds } })
const isGrey = (date: string, entries?: LogEntry[]) => mount(DayCard, { props: { date, today: TODAY, ...(entries && { entries }) } }).find('.day-card').classes('is-missed')

it('is grey once the day is over without its minimum', () => {
  expect([isGrey('2026-12-30', []), isGrey('2026-12-30', [run(300)]), isGrey('2026-12-30', [run(1200)])]).toEqual([true, true, false])
  // Today can still be done, and an unread log says nothing.
  expect([isGrey(TODAY, []), isGrey('2026-12-30')]).toEqual([false, false])
})
