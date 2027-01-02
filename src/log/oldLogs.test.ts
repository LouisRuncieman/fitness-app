// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { formatCsv } from '../csv'
import { libraryNames } from './library'
import { createEntry, decodeLog, encodeDeletion, encodeEntries, encodeOrder, type LogEntry } from './log'
import { isOld, oldLogRequest, readOldLog } from './oldLogs'

const TODAY = '2027-01-01'
const HEAD = 'date,exercise,sets,reps,weight,time,distance,rpe,notes,original'
const empty = decodeLog('')
const read = (rows: string, entries: LogEntry[] = []) => readOldLog(`${HEAD}\n${rows}`, decodeLog(encodeEntries(entries)), TODAY)

it('reads a table, keeps the words it came from, and saves it as of that day', () => {
  const { entries, problems, unknown } = readOldLog(`Here it is:\n\`\`\`csv\n${HEAD}\n2024-03-18,back squat,3,5,100,,,8,"felt good, fast",BS 3x5 100\n2024-03-18,Zercher March,,,,7:30,,,,\n\`\`\`\nAnything else?`, empty, TODAY)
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
  expect(readOldLog('no table', empty, TODAY).problems).toHaveLength(1)
  expect(readOldLog('date,exercise\n2024-03-18,Squat', empty, TODAY).problems[0]).toContain('sets')
})

it('asks for exactly the table it reads, with every name it knows', () => {
  const text = oldLogRequest(TODAY)
  // With the column for circuits, which an older table may leave out.
  expect(text).toContain(HEAD.replace('distance,', 'distance,calories,').replace('notes,', 'notes,circuit,'))
  expect(read(formatCsv(libraryNames().map((name) => ['2024-03-18', name, ...Array<string>(8).fill('')])).slice(1))).toMatchObject({ problems: [], unknown: [] })
})

it('corrects a day that was added before, and keeps what was changed or deleted in the app', () => {
  const table = (kg: number, note = '') => `2024-03-18,Squat,3,5,${kg},,,,${note},\n2024-03-18,Plank,,,,1:00,,,,\n2024-03-19,Dip,3,5,20,,,,,`
  const first = read(table(100)).entries
  expect(first.map(({ exercise }) => exercise!.name)).toEqual(['Squat', 'Plank', 'Weighted Dip'])
  const fixed = read(table(102.5), first)
  expect(fixed).toMatchObject({ changed: ['2024-03-18'], gone: [first[0]!.id], known: 2, entries: [{ exercise: { weight: '102.5' } }] })
  // Back to what it was, which is in the file as deleted.
  const log = decodeLog(encodeEntries(first) + encodeDeletion(first[0]!.id) + encodeEntries(fixed.entries))
  expect(readOldLog(`${HEAD}\n${table(100)}`, log, TODAY)).toMatchObject({ gone: [fixed.entries[0]!.id], entries: [{ id: first[0]!.id }] })
  // One that was deleted by hand does not come back with the same table.
  const without = decodeLog(encodeEntries(first) + encodeDeletion(first[0]!.id))
  expect(readOldLog(`${HEAD}\n${table(100)}`, without, TODAY)).toMatchObject({ entries: [], gone: [], changed: [], known: 2, out: 1 })
})

it('reads many years in a moment', () => {
  const rows = Array.from({ length: 12000 }, (_, i) => `${new Date(Date.UTC(2015, 0, 1 + Math.floor(i / 6))).toISOString().slice(0, 10)},Back Squat,3,5,${i % 200},,,,,`).join('\n')
  const start = performance.now()
  expect(read(rows).entries).toHaveLength(12000)
  expect(performance.now() - start).toBeLessThan(3000)
})

it('notices that a corrected table has the same workouts on another date', () => {
  const first = read('2024-03-18,Squat,3,5,100,,,,,\n2024-03-25,Plank,,,,1:00,,,,').entries
  const found = read('2023-03-18,Squat,3,5,100,,,,,', first)
  expect(found).toMatchObject({ gone: [], moved: [{ date: '2024-03-18', to: '2023-03-18', ids: [first[0]!.id] }] })
  expect(read('2023-04-01,Squat,3,5,90,,,,,', first).moved).toEqual([])
  expect(read('1024-03-18,Squat,3,5,100,,,,,').problems).toHaveLength(1)
})

it('takes no routine that is done again for a wrong date', () => {
  const run = (...dates: string[]) => dates.map((date) => `${date},Run,,,,30,5 km,,,`).join('\n')
  const first = read(run('2023-03-01', '2023-03-08')).entries
  expect(read(run('2024-05-01'), first).moved).toEqual([])
  expect(read(run('2024-03-01'), first).moved).toEqual([])
  expect(read(run('2024-05-01'), first.slice(0, 1)).moved).toEqual([])
  // Day and month were swapped.
  expect(read(run('2023-01-03'), first.slice(0, 1)).moved).toMatchObject([{ date: '2023-03-01', to: '2023-01-03' }])
})

it('reads every table of an answer with one for each year', () => {
  const block = (date: string) => `\`\`\`csv\n${HEAD}\n${date},Squat,3,5,100,,,,,\n\`\`\``
  expect(readOldLog(`2023:\n${block('2023-03-18')}\n2024:\n${block('2024-03-18')}`, empty, TODAY).entries.map(({ date }) => date)).toEqual(['2023-03-18', '2024-03-18'])
})

it('adds nothing of a paste with two versions of a day, or with rows outside a table', () => {
  const row = '2024-03-18,Squat,3,5,100,,,,,'
  expect(readOldLog(`${HEAD}\n${row}\nCorrected:\n\`\`\`\n${HEAD}\n${row}\n\`\`\``, empty, TODAY)).toMatchObject({ entries: [], problems: [expect.stringContaining('2024-03-18 is in more than one table')] })
  expect(readOldLog(`\`\`\`\n${HEAD}\n${row}\n\`\`\`\n\`\`\`\n2024-03-18,Plank,,,,1:00,,,,\n\`\`\``, empty, TODAY)).toMatchObject({ entries: [], problems: [expect.stringContaining('1 row stands outside')] })
})

it('sees no wrong date in a day that the table still has', () => {
  const first = read('2024-03-18,Run,,,,30,5 km,,,').entries
  const own = createEntry('mine', '2024-03-18', new Date(), { name: 'Plank' })
  expect(read('2024-03-18,Run,,,,30,5 km,,,\n2023-03-18,Run,,,,30,5 km,,,', [...first, own])).toMatchObject({ taken: ['2024-03-18'], moved: [] })
})

it('keeps the order of the table on a day that is corrected', () => {
  const first = read('2024-03-18,Squat,3,5,100,,,,,\n2024-03-18,Plank,,,,1:00,,,,').entries
  const { entries, gone, orders } = read('2024-03-18,Squat,3,5,105,,,,,\n2024-03-18,Plank,,,,1:00,,,,', first)
  const after = decodeLog(encodeEntries(first) + gone.map(encodeDeletion).join('') + encodeEntries(entries) + orders.map(([date, ids]) => encodeOrder(date, ids)).join(''))
  expect(after.entries.map(({ exercise }) => exercise!.name)).toEqual(['Squat', 'Plank'])
})

it('keeps a list of reps as its sets, in the table and in what was saved before', async () => {
  const { listsApart } = await import('./sets')
  const { entries, problems } = read('2025-01-14,Pull-up,,"10,7,7,7,5",,,,,strict,PU 10 7 7 7 5')
  expect(problems).toEqual([])
  expect(entries.map(({ exercise, extra }) => [exercise!.sets, exercise!.reps, exercise!.notes, extra])).toEqual([['1', '10', 'strict', undefined], ['3', '7', undefined, true], ['1', '5', undefined, true]])
  expect(read('2025-01-14,Pull-up,3,"10,7",,,,,,').problems[0]).toContain('reps lists 2')
  expect(read('2025-01-14,Pull-up,3,8-10,,,,,,').problems[0]).toContain('reps is "8-10"')
  // As an earlier version saved it: on one line, with another exercise after it.
  const before = createEntry(entries[0]!.id, '2025-01-14', new Date(), { name: 'Pull-up', sets: '1', reps: '10,7,7,7,5', notes: 'strict' })
  const after = createEntry('b', '2025-01-14', new Date(), { name: 'Plank', time: '1:00' })
  const saved = encodeEntries([before, after])
  const change = listsApart(decodeLog(saved).entries, new Set())
  const fixed = decodeLog(saved + encodeEntries(change.entries) + change.orders.map(([date, ids]) => encodeOrder(date, ids)).join(''))
  expect(fixed.entries.map(({ id }) => id)).toEqual([...entries.map(({ id }) => id), 'b'])
  expect(fixed.entries[0]!.original_text).toBe(before.raw_text)
  expect(listsApart(fixed.entries, fixed.seenIds).entries).toEqual([])
  // Typed as a list again, it leaves the other lines where they are, and a time is only counted once.
  const again = listsApart([{ ...fixed.entries[0]!, exercise: { name: 'Pull-up', reps: '10,9', time: '10' } }], fixed.seenIds).entries
  expect(again.map(({ id, exercise }) => [id, exercise!.time])).toEqual([[before.id, '10'], [`${before.id}.4`, undefined]])
  // A restore keeps a deletion or a correction of the whole line, made before it was taken apart.
  const { mergeLog } = await import('../backup/merge')
  const split = saved + encodeEntries(change.entries)
  const idsIn = (current: string, backup: string) => decodeLog(mergeLog(current, backup, TODAY)).entries.map(({ id, exercise }) => `${id === before.id ? 'first' : id === 'b' ? 'b' : 'part'} ${exercise!.reps ?? ''}`.trim()).sort()
  expect(idsIn(split, saved + encodeDeletion(before.id))).toEqual(['b'])
  expect(idsIn(split, saved + encodeEntries([{ ...before, exercise: { name: 'Pull-up', sets: '5', reps: '7' } }]))).toEqual(['b', 'first 7'])
  expect(idsIn(saved + encodeDeletion(before.id), split)).toEqual(idsIn(split, saved + encodeDeletion(before.id)).concat().sort())
  expect(idsIn(split, saved)).toEqual(['b', 'first 10', 'part 5', 'part 7'])
})

it('keeps a circuit, and the ids of rows that are in none', () => {
  const head = 'date,exercise,sets,reps,weight,time,distance,rpe,notes,original'
  const withColumn = head.replace('notes,', 'notes,circuit,')
  const old = readOldLog(`${head}\n2024-03-18,Burpee,3,10,,,,,,`, { entries: [], seenIds: new Set() }, '2027-01-02')
  const next = readOldLog(`${withColumn}\n2024-03-18,Burpee,3,10,,,,,,,\n2024-03-19,Burpee,3,10,,,,,,1,\n2024-03-19,Push-up,3,5,,,,,,1,`, { entries: [], seenIds: new Set() }, '2027-01-02')
  expect(next.problems).toEqual([])
  expect(next.entries[0]!.id).toBe(old.entries[0]!.id)
  expect(next.entries.map(({ circuit }) => circuit)).toEqual([undefined, 'old-2024-03-19-1', 'old-2024-03-19-1'])
})

it('takes calories in their own column or in the distance, and rows without them keep their id', () => {
  const head = HEAD.replace('distance,', 'distance,calories,')
  const rows = readOldLog(`${head}\n2024-03-18,Rowing Machine,,,,7:30,,45,,,row`, empty, TODAY)
  expect(rows.entries[0]!.exercise).toEqual({ name: 'Rowing Machine', time: '7:30', calories: '45' })
  expect(read('2024-03-18,Rowing Machine,,,,,45 cal,,,row').entries[0]!.exercise).toEqual({ name: 'Rowing Machine', calories: '45' })
  const without = read('2024-03-18,Squat,3,5,100,,,,,').entries[0]!.id
  expect(readOldLog(`${head}\n2024-03-18,Squat,3,5,100,,,,,,`, empty, TODAY).entries[0]!.id).toBe(without)
})
