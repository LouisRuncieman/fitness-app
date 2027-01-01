// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { formatCsv } from '../csv'
import { libraryNames } from './library'
import { createEntry, decodeLog, encodeDeletion, encodeEntries, type LogEntry } from './log'
import { isOld, oldLogRequest, readOldLog } from './oldLogs'

const TODAY = '2027-01-01'
const HEAD = 'date,exercise,sets,reps,weight,time,distance,rpe,notes,original'
const read = (rows: string, entries: LogEntry[] = []) => readOldLog(`${HEAD}\n${rows}`, { entries }, TODAY)

it('reads a table, keeps the words it came from, and saves it as of that day', () => {
  const { entries, problems, unknown } = readOldLog(`Here it is:\n\`\`\`csv\n${HEAD}\n2024-03-18,back squat,3,5,100,,,8,"felt good, fast",BS 3x5 100\n2024-03-18,Zercher March,,,,7:30,,,,\n\`\`\`\nAnything else?`, { entries: [] }, TODAY)
  expect(problems).toEqual([])
  expect(unknown).toEqual(['Zercher March'])
  expect(entries[0]).toMatchObject({ date: '2024-03-18', logged_at: '2024-03-18T12:00:00.000Z', original_text: 'BS 3x5 100', exercise: { name: 'Squat', sets: '3', reps: '5', weight: '100', rpe: '8', notes: 'felt good, fast' } })
  expect(decodeLog(encodeEntries(entries)).entries).toEqual(entries)
})

it('adds nothing twice, also of two rows that are the same, and can be added again once taken out', () => {
  const rows = '2024-03-18,Plank,,,,1:00,,,,\n2024-03-18,Plank,,,,1:00,,,,'
  const first = read(rows).entries
  expect(new Set(first.map(({ id }) => id)).size).toBe(2)
  expect(first.every(isOld)).toBe(true)
  expect(read(rows, first)).toMatchObject({ entries: [], known: 2 })
  const after = decodeLog(encodeEntries(first) + first.map(({ id }) => encodeDeletion(id)).join('') + encodeEntries(read(rows).entries))
  expect(after.entries).toHaveLength(2)
})

it('leaves days alone that were logged in the app, but not those with only a workout from the watch', () => {
  const own = createEntry('a', '2026-12-30', new Date(), { name: 'Squat' })
  const watch: LogEntry = { id: 'w', date: '2026-12-29', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 900 } }
  const found = read('2026-12-30,Plank,,,,1:00,,,,\n2026-12-29,Plank,,,,1:00,,,,', [own, watch])
  expect([found.taken, found.entries.map(({ date }) => date)]).toEqual([['2026-12-30'], ['2026-12-29']])
})

it('says what is wrong with each row', () => {
  const { problems } = read(['2027-01-01,Squat,3,5,100,,,,,', '18/03/2024,Squat,3,5,100,,,,,', '2024-02-31,Squat,,,,,,,,', '2024-03-18,,3,5,,,,,,', '2024-03-18,Squat,3,5,225lb,,,11,,', '2024-03-18,Squat,3,5,100,,,,easy, fast,x', '2024-03-18,Run,,,,soon,5,,,'].join('\n'))
  const expected = ['before today', 'a real day', 'a real day', 'no exercise', 'weight is "225lb"', 'rpe is "11"', 'has 11 cells', 'time is "soon"', 'distance is "5"']
  expect(problems.map((problem, index) => problem.includes(expected[index]!))).toEqual(expected.map(() => true))
  expect(readOldLog('no table', { entries: [] }, TODAY).problems).toHaveLength(1)
  expect(readOldLog('date,exercise\n2024-03-18,Squat', { entries: [] }, TODAY).problems[0]).toContain('sets')
})

it('asks for exactly the table it reads, with every name it knows', () => {
  const text = oldLogRequest(TODAY)
  expect(text).toContain(HEAD)
  expect(read(formatCsv(libraryNames().map((name) => ['2024-03-18', name, ...Array<string>(8).fill('')])).slice(1))).toMatchObject({ problems: [], unknown: [] })
})
