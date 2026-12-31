import { expect, it } from 'vitest'
import { bundledCsv, program } from './bundled'
import { cleanCsv, previewProgram } from './import'

const TODAY = '2026-12-31'
const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'

it('finds the CSV in a message from a chat', () => {
  expect(cleanCsv(`Here you go:\n\`\`\`csv\n${HEADER}\n\`\`\`\nEnjoy!`)).toBe(`${HEADER}\n`)
  expect(cleanCsv(`\n${HEADER}\n`)).toBe(`${HEADER}\n`)
})

it('sees no change in the same program', () => {
  expect(previewProgram('Same', bundledCsv, program, TODAY, false).changes).toEqual([])
})

it('lists what is changed, added and removed from today on', () => {
  const csv = `${HEADER}\n2026-12-30,Wed,Old,g,m,yoga,1\n2026-12-31,Thu,Yoga,g,m,yoga,1\n2027-02-01,Mon,New,g,m,running,1`
  const { changes } = previewProgram('Next', csv, program, TODAY, false)
  expect(changes[0]).toMatchObject({ date: TODAY, before: { session: 'Upper + core' }, after: { session: 'Yoga' } })
  expect(changes[1]).toMatchObject({ date: '2027-01-01', after: undefined })
  expect(changes.at(-1)).toMatchObject({ date: '2027-02-01', before: undefined, after: { session: 'New' } })
  // Once something is logged today, its plan stays.
  expect(previewProgram('Next', csv, program, TODAY, true).changes[0]!.date).toBe('2027-01-01')
})

it('refuses what cannot be used', () => {
  const preview = (text: string) => () => previewProgram('x', text, program, TODAY, false)
  expect(preview(HEADER)).toThrow('no days')
  expect(preview(`${HEADER}\n2026-12-29,Tue,Squat,g,m,yoga,1`)).toThrow('in the past')
  expect(preview(`${HEADER}\n2027-01-01,Fri,Squat 3\uFFFD5,g,m,yoga,1`)).toThrow('UTF-8')
})
