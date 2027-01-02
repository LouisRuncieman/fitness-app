import { parseProgram } from './program'
import { expect, it } from 'vitest'
import { bundledCsv, program } from './bundled'
import { cleanCsv, previewProgram } from './import'

const TODAY = '2026-12-31'
const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'
const NAMED = 'Date,Session,Short name,Goal session,15-minute minimum,Type'

it('finds the CSV in a message from a chat', () => {
  expect(cleanCsv(`Here you go:\n\`\`\`csv\n${HEADER}\n\`\`\`\nEnjoy!`)).toBe(`${HEADER}\n`)
  expect(cleanCsv(`\n${HEADER}\n`)).toBe(`${HEADER}\n`)
  // Copied without the marks.
  const rows = `${HEADER}\n2027-01-01,Fri,A,g,m,yoga,1\n\n2027-01-02,Sat,B,g,m,yoga,1`
  expect(cleanCsv(`I made it lighter.\n\n${rows}\n\nDate changes are up to you.\n\nEnjoy!`)).toBe(`${rows}\n`)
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

it('keeps the days until a program that starts later', () => {
  const csv = `${HEADER}\n2027-01-20,Wed,New,g,m,running,1`
  const { changes, source, days } = previewProgram('Next', csv, program, TODAY, false)
  expect(changes.map(({ date }) => date)).toEqual(['2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23'])
  expect([source.kept!.length, days.length]).toEqual([20, 21])
  // Going back to a program brings back what it had kept, not what is there now.
  expect(previewProgram('Next', csv, days.slice(5), TODAY, false, source.kept).days).toEqual(days)
})

it('refuses what cannot be used', () => {
  const preview = (text: string) => () => previewProgram('x', text, program, TODAY, false)
  expect(preview(HEADER)).toThrow('no days')
  expect(preview(`${HEADER}\n2026-12-29,Tue,Squat,g,m,yoga,1`)).toThrow('in the past')
  expect(preview(`${HEADER}\n2027-01-01,Fri,Squat 3\uFFFD5,g,m,yoga,1`)).toThrow('UTF-8')
})

it('sees no change in a day that an older version stored with how hard it is', () => {
  const text = `${HEADER}\n2027-01-05,Tue,Yoga,g,m,yoga,1`
  const old = previewProgram('a', text, [], '2027-01-01', false).days.map((day) => ({ ...day, effort: 1 }))
  expect(previewProgram('a', text, old, '2027-01-01', false).changes).toEqual([])
})

it('counts a new short name as a change, but not the one the day was already shown with', () => {
  const plain = parseProgram('Date,Session,Goal session,15-minute minimum,Type\n2027-03-01,Squat,Go,Go,weight training')
  const changes = (name: string) => previewProgram('a', `${NAMED}\n2027-03-01,Squat,${name},Go,Go,weight training`, plain, '2027-02-01', false).changes
  expect(changes('Squat')).toEqual([])
  expect(changes('Legs')).toHaveLength(1)
})
