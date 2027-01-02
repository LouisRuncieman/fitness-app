// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { parseBackup } from './backup'

it('restores the log of an automatic backup whose profile the app cannot read', () => {
  const text = JSON.stringify({ app: 'quarter', version: 1, auto: true, savedAt: '2027-01-02T03:00:00Z', log: 'x\n', profile: '{"targets":1}', program: '{}', settings: {} })
  expect(parseBackup(text)).toMatchObject({ log: 'x\n', profile: null, program: null })
  expect(() => parseBackup(text.replace('"auto":true,', ''))).toThrow('damaged')
})
