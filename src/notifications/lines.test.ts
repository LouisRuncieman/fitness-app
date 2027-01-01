import { expect, it } from 'vitest'
import { asText, lineAt } from './lines'
import lines from './lines.json'

it('uses every line before repeating one', () => {
  const count = lines.any.length
  expect(new Set(Array.from({ length: count }, (_, index) => lineAt('any', index))).size).toBe(count)
  expect(lineAt('any', count)).toBe(lineAt('any', 0))
})

it('names who said it and has a source for every quote', () => {
  expect(asText(lineAt('rest', 0))).toMatch(/^“.+” (Epictetus|Seneca|Marcus Aurelius)$/)
  for (const line of Object.values(lines).flat()) expect('by' in line).toBe('source' in line)
})
