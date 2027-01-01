import { expect, it } from 'vitest'
import { circuitTitle } from './circuit'
import { createEntry } from './log'

it('is a superset of two and a circuit of more, with its rounds', () => {
  const entries = ['Push-up', 'Barbell Row', 'Plank'].map((name, index) => createEntry(`${index}`, '2027-01-02', new Date(), { name, sets: '5' }))
  expect([circuitTitle(entries), circuitTitle(entries.slice(0, 2))]).toEqual(['Circuit · 5 rounds', 'Superset · 5 rounds'])
})
