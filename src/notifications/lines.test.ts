import { expect, it } from 'vitest'
import { addDays } from '../program/program'
import { lineFor } from './lines'
import lines from './lines.json'

it('uses every line before repeating one', () => {
  const count = lines.any.length
  const shown = Array.from({ length: count }, (_, index) => lineFor(addDays('2027-01-01', index), 'any'))
  expect(new Set(shown).size).toBe(count)
  expect(lineFor(addDays('2027-01-01', count), 'any')).toBe(shown[0])
})

it('does not get stuck on one line when a kind of day comes once a week', () => {
  for (const kind of ['big', 'rest'] as const) {
    const shown = lines[kind].map((_, week) => lineFor(addDays('2027-01-03', week * 7), kind))
    expect(new Set(shown).size).toBe(lines[kind].length)
  }
})

it('names who said it and has a source for every quote', () => {
  expect(lineFor('2027-01-03', 'big')).toMatch(/^“.+” (Epictetus|Seneca|Marcus Aurelius)$/)
  for (const line of Object.values(lines).flat()) expect('by' in line).toBe('source' in line)
})
