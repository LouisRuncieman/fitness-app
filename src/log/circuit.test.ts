import { expect, it } from 'vitest'
import { liftsIn } from '../progress/lifts'
import { circuitEntries, circuitTitle } from './circuit'

it('logs each move with the rounds as its sets, kept together', () => {
  const moves = [
    { name: 'push ups', amount: '10', weight: '' },
    { name: 'Barbell Row', amount: '10', weight: '40' },
    { name: 'Plank', amount: '30 sec', weight: '' },
    { name: '', amount: '', weight: '' },
  ]
  const entries = circuitEntries({ id: 'c', date: '2027-01-02', rounds: '5', moves }, new Date())
  expect(entries.map(({ raw_text }) => raw_text)).toEqual(['Push-up 5×10', 'Barbell Row 5×10 40kg', 'Plank 5 sets 30 sec'])
  expect(entries.every(({ circuit }) => circuit === 'c')).toBe(true)
  expect([circuitTitle(entries), circuitTitle(entries.slice(0, 2))]).toEqual(['Circuit · 5 rounds', 'Superset · 5 rounds'])
  expect(liftsIn(entries)[0]!.volume).toBe(2000)
})
