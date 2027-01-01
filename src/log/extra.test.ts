import { expect, it } from 'vitest'
import { notDone } from './history'
import type { LogEntry } from './log'

const entry = (extra?: true): LogEntry => ({ id: '1', date: '2027-01-14', logged_at: '', raw_text: 'Press 5', exercise: { name: 'Press' }, ...(extra && { extra }) })

it('leaves the plan’s back-off line open when sets are added to the first line', () => {
  const plans = [{ name: 'Press', sets: '4' }, { name: 'Press', sets: '2' }]
  expect(notDone(plans, [entry(), entry(true)])).toEqual([plans[1]])
})
