import { beforeEach, expect, it, vi } from 'vitest'
import { encodeEntries } from '../log/log'

const files = new Map<string, string>()
let failOn = ''
const check = (action: string) => {
  if (failOn === action) throw new Error('disk full')
}
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: {
    async readFile({ path }: { path: string }) {
      check(`read ${path}`)
      if (!files.has(path)) throw new Error('File does not exist.')
      return { data: files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      check(`write ${path}`)
      files.set(path, data)
    },
    async appendFile({ path, data }: { path: string; data: string }) {
      check(`append ${path}`)
      files.set(path, (files.get(path) ?? '') + data)
    },
  },
}))

const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'
const next = { name: 'Next', csv: `${HEADER}\n2026-12-29,Tue,Rewritten,g,m,yoga,1\n2026-12-31,Thu,Yoga,g,m,yoga,1\n2027-01-01,Fri,Swim,g,m,conditioning,2` }

/** As after the app has been closed. */
async function open() {
  vi.resetModules()
  const current = await import('./current')
  const storage = await import('../log/storage')
  const sessions = (...dates: string[]) => dates.map((date) => current.schedule.value.find((day) => day.date === date)?.session)
  return { ...current, ...storage, sessions }
}

beforeEach(() => {
  files.clear()
  failOn = ''
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 12, 0), toFake: ['Date'] })
})

it('starts with the built-in program', async () => {
  const app = await open()
  await app.loadProgram()
  expect(app.sessions('2026-12-29', '2027-01-01')).toEqual(['Squat', 'S2OH technique + upper'])
})

it('changes only the days still open, and remembers it', async () => {
  let app = await open()
  await app.changeProgram(next)
  const expected = ['Squat', 'Easy run', 'Yoga', 'Swim', undefined]
  const dates = ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']
  expect(app.sessions(...dates)).toEqual(expected)
  app = await open()
  await app.loadProgram()
  app.dayPlans.value = (await app.readLog()).plans
  expect(app.sessions(...dates)).toEqual(expected)
  expect(app.source.value.name).toBe('Next')

  await app.changeProgram(app.previous.value!)
  expect(app.sessions(...dates)).toEqual(['Squat', 'Easy run', 'Upper + core', 'S2OH technique + upper', 'Metcon familiarisation'])
})

it('keeps the days before a program that starts later, also after closing the app', async () => {
  let app = await open()
  await app.loadProgram()
  const kept = app.program.value.filter(({ date }) => date >= '2026-12-31' && date < '2027-01-02')
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-01-02,Sat,Yoga,g,m,yoga,1`, kept })
  app = await open()
  await app.loadProgram()
  expect(app.sessions('2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03')).toEqual(['Upper + core', 'S2OH technique + upper', 'Yoga', undefined])
})

it("keeps today's plan once something is logged", async () => {
  files.set('log.jsonl', encodeEntries([{ id: 'a', date: '2026-12-31', logged_at: '', raw_text: 'Push-ups' }]))
  const app = await open()
  await app.changeProgram(next)
  expect(app.sessions('2026-12-31', '2027-01-01')).toEqual(['Upper + core', 'Swim'])
})

it('changes today if what is logged does not reach the minimum', async () => {
  files.set('log.jsonl', encodeEntries([{ id: 'a', date: '2026-12-31', logged_at: '', raw_text: 'Run 5:00', watch: { kind: 'running', seconds: 300 } }]))
  let app = await open()
  await app.changeProgram(next)
  expect(app.sessions('2026-12-31')).toEqual(['Yoga'])
  app = await open()
  await app.loadProgram()
  app.dayPlans.value = (await app.readLog()).plans
  expect(app.sessions('2026-12-31')).toEqual(['Yoga'])
})

it('exports the whole program after the days left were changed', async () => {
  const app = await open()
  await app.loadProgram()
  const before = app.program.value
  app.dayPlans.value = (await app.keepPlans(before, '2026-12-31')).plans
  const rows = before.filter(({ date }) => date >= '2026-12-31').map((day) => `${day.date},,Changed,g,m,yoga,1`)
  await app.changeProgram({ name: 'Rest', csv: `${HEADER}\n${rows.join('\n')}` })
  const whole = app.wholeProgram()
  expect([whole[0]!.date, whole.at(-1)!.date, whole.length]).toEqual([before[0]!.date, before.at(-1)!.date, before.length])
  expect(whole[0]).toEqual(before[0])
  expect(whole.at(-1)!.session).toBe('Changed')
})

it('exports a later program from its own first day', async () => {
  const app = await open()
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-01-05,Tue,Yoga,g,m,yoga,1`, kept: [...(await app.loadProgram(), app.program.value.filter(({ date }) => date < '2027-01-05'))] })
  // Once it has begun, it is the whole of it.
  vi.setSystemTime(new Date(2027, 0, 5, 12, 0))
  expect(app.wholeProgram().map(({ date }) => date)).toEqual(['2027-01-05'])
})

it('exports the program being followed along with the one that comes after it', async () => {
  const app = await open()
  await app.loadProgram()
  const running = app.program.value
  app.dayPlans.value = (await app.keepPlans(running, '2026-12-31')).plans
  const kept = running.filter(({ date }) => date >= '2026-12-31')
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-02-01,Mon,Yoga,g,m,yoga,1`, kept })
  const whole = app.wholeProgram()
  expect([whole[0]!.date, whole.at(-1)!.date, whole.length]).toEqual([running[0]!.date, '2027-02-01', running.length + 1])
  // Until it begins, Current program ends where the one being followed does.
  expect(app.shownSpan()).toEqual({ first: running[0]!.date, last: running.at(-1)!.date })
  // Also with a corrected copy of it, which ends the same day.
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-02-01,Mon,Swim,g,m,yoga,1`, kept })
  expect(app.shownSpan().last).toBe(running.at(-1)!.date)
  // Between the two, it is the next one that is shown.
  vi.setSystemTime(new Date(2027, 0, 31, 12, 0))
  expect(app.shownSpan()).toEqual({ first: '2027-02-01', last: '2027-02-01' })
  vi.setSystemTime(new Date(2026, 11, 31, 12, 0))
  // Also after a corrected one is imported in its place.
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-02-02,Tue,Yoga,g,m,yoga,1`, kept })
  expect(app.wholeProgram()[0]).toEqual(running[0])
})

it('does not add a next program corrected the day before it begins to the one before', async () => {
  const app = await open()
  await app.loadProgram()
  const kept = app.program.value.filter(({ date }) => date >= '2026-12-31')
  const later = (session: string) => ({ name: 'Later', csv: `${HEADER}\n2027-02-01,Mon,${session},g,m,yoga,1`, kept })
  await app.changeProgram(later('Yoga'))
  vi.setSystemTime(new Date(2027, 0, 31, 12, 0))
  await app.changeProgram(later('Row'))
  expect(app.shownSpan()).toEqual({ first: '2027-02-01', last: '2027-02-01' })
  vi.setSystemTime(new Date(2027, 1, 1, 12, 0))
  expect(app.shownSpan()).toEqual({ first: '2027-02-01', last: '2027-02-01' })
})

it('keeps its first days when it is adjusted after the next one has been imported', async () => {
  const app = await open()
  await app.loadProgram()
  const running = app.program.value
  app.dayPlans.value = (await app.keepPlans(running, '2026-12-31')).plans
  const kept = running.filter(({ date }) => date >= '2026-12-31')
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-02-01,Mon,Yoga,g,m,yoga,1`, kept })
  await app.changeProgram({ name: 'Adjusted', csv: `${HEADER}\n${kept.map((day) => `${day.date},,Changed,g,m,yoga,1`).join('\n')}` })
  expect(app.shownSpan()).toEqual({ first: running[0]!.date, last: running.at(-1)!.date })
})

it('keeps each program apart, however many are added and corrected', async () => {
  const app = await open()
  await app.loadProgram()
  const running = app.program.value
  app.dayPlans.value = (await app.keepPlans(running, '2026-12-31')).plans
  const first = running[0]!.date
  const ends = running.at(-1)!.date
  const add = (...dates: string[]) => {
    const until = app.program.value.filter(({ date }) => date >= '2026-12-31' && date < dates[0]!)
    return app.changeProgram({ name: dates[0]!, csv: `${HEADER}\n${dates.map((date) => `${date},,Yoga,g,m,yoga,1`).join('\n')}`, kept: until })
  }
  await add('2027-02-01', '2027-02-28')
  // A third, before the second has begun.
  await add('2027-03-01', '2027-03-31')
  // And the third is corrected to start later.
  await add('2027-03-08', '2027-03-31')
  expect(app.shownSpan()).toEqual({ first, last: ends })
  vi.setSystemTime(new Date(2027, 1, 10, 12, 0))
  expect(app.shownSpan()).toEqual({ first: '2027-02-01', last: '2027-02-28' })
  vi.setSystemTime(new Date(2027, 2, 2, 12, 0))
  expect(app.shownSpan()).toEqual({ first: '2027-03-01', last: '2027-03-31' })
})

it('stays two programs when an export with both in it is imported again', async () => {
  const app = await open()
  await app.loadProgram()
  const running = app.program.value
  app.dayPlans.value = (await app.keepPlans(running, '2026-12-31')).plans
  const kept = running.filter(({ date }) => date >= '2026-12-31')
  await app.changeProgram({ name: 'Later', csv: `${HEADER}\n2027-02-01,Mon,Yoga,g,m,yoga,1`, kept })
  const whole = app.wholeProgram()
  await app.changeProgram({ name: 'Export', csv: `${HEADER}\n${whole.map(({ date }) => `${date},,Yoga,g,m,yoga,1`).join('\n')}` })
  expect(app.shownSpan()).toEqual({ first: running[0]!.date, last: running.at(-1)!.date })
})

it('reads the two programs of a file stored by the version before', async () => {
  const app = await open()
  const stored = (date: string) => ({ name: 'Later', csv: `${HEADER}\n${date},,Yoga,g,m,yoga,1` })
  // The next one was corrected, so the one kept as the previous is its first copy.
  files.set('program.json', JSON.stringify({ current: { ...stored('2027-02-01'), lead: '2026-12-29', upto: '2027-01-23' }, previous: stored('2027-02-01'), from: '2026-12-31' }))
  await app.loadProgram()
  expect(app.shownSpan()).toEqual({ first: '2026-12-29', last: '2027-01-23' })
  // Older still, with no word of where the first one ends.
  const older = await open()
  const led = { ...stored('2027-02-01'), lead: '2026-12-29' }
  files.set('program.json', JSON.stringify({ current: led, previous: led, from: '2026-12-31' }))
  await older.loadProgram()
  expect(older.shownSpan()).toEqual({ first: '2026-12-29', last: '2027-01-31' })
})

it('takes an edited day to come back to the new program, and not to the one before', async () => {
  const app = await open()
  await app.loadProgram()
  const dates = ['2027-01-01']
  for (const date of dates) {
    const day = app.program.value.find((other) => other.date === date)!
    await app.savePlan(date, day, { ...day, session: 'Mine' })
  }
  await app.changeProgram(next)
  expect(app.sessions(...dates)).toEqual(['Mine'])
  for (const date of dates) app.dayPlans.value = await app.savePlan(date, undefined)
  expect(app.sessions(...dates)).toEqual(['Swim'])
})

it('keeps an edited day through a new program, and can undo the edit', async () => {
  const app = await open()
  await app.loadProgram()
  const day = app.program.value.find(({ date }) => date === '2026-12-31')!
  await app.savePlan(day.date, day, { ...day, session: 'Short run' })
  await app.changeProgram(next)
  expect(app.sessions('2026-12-31')).toEqual(['Short run'])
  await app.savePlan(day.date, undefined)
  app.dayPlans.value = (await app.readLog()).plans
  expect(app.sessions('2026-12-31')).toEqual(['Upper + core'])
})

it.each(['read log.jsonl', 'append log.jsonl', 'write program-backup.json', 'write program.json'])('changes nothing if it cannot %s', async (action) => {
  const app = await open()
  failOn = action
  await expect(app.changeProgram(next)).rejects.toThrow('disk full')
  expect(app.sessions('2026-12-31')).toEqual(['Upper + core'])
  expect(files.has('program.json')).toBe(false)
})

it('uses the backup of a damaged file, and says so when both are damaged', async () => {
  await (await open()).changeProgram(next)
  files.set('program.json', '{"cur')
  let app = await open()
  await app.loadProgram()
  expect(app.source.value.name).toBe('Next')

  files.set('program-backup.json', '')
  app = await open()
  await expect(app.loadProgram()).rejects.toThrow('damaged')
  // The built-in plan must not be taken for what was prescribed.
  const before = files.get('log.jsonl')
  vi.setSystemTime(new Date(2027, 0, 3, 12, 0))
  expect(app.sessions('2027-01-03')).toEqual([undefined])
  await app.changeProgram({ name: 'Again', csv: `${HEADER}\n2027-01-03,Sun,Yoga,g,m,yoga,1` })
  expect(files.get('log.jsonl')).toBe(before)
  await expect(app.loadProgram()).resolves.toBeUndefined()
})

it('uses the backup when the file cannot be read', async () => {
  await (await open()).changeProgram(next)
  failOn = 'read program.json'
  const app = await open()
  await app.loadProgram()
  expect(app.source.value.name).toBe('Next')
})

it('keeps a rest day with something logged as it was', async () => {
  vi.setSystemTime(new Date(2027, 0, 25, 12, 0))
  files.set('log.jsonl', encodeEntries([{ id: 'a', date: '2027-01-25', logged_at: '', raw_text: '15-minute minimum done', minimum: true }]))
  const app = await open()
  await app.changeProgram({ name: 'Next', csv: `${HEADER}\n2027-01-25,Mon,Yoga,g,m,yoga,1` })
  expect(app.sessions('2027-01-25')).toEqual([undefined])
})

it.each([false, true])('goes back to the program before, if an import is cut short (second import: %s)', async (second) => {
  if (second) await (await open()).changeProgram(next)
  let app = await open()
  await app.changeProgram({ name: 'Third', csv: `${HEADER}\n2027-01-01,Fri,Third,g,m,yoga,1` })
  // As if the backup had not been brought up to date yet, and the file was only half written.
  files.set('program-backup.json', JSON.stringify(second ? { current: next, from: '2026-12-31' } : { current: { name: 'Built-in program', csv: app.previous.value!.csv }, from: '' }))
  files.set('program.json', '{"cur')
  app = await open()
  await app.loadProgram()
  expect(app.sessions('2027-01-01')).toEqual([second ? 'Swim' : 'S2OH technique + upper'])
})

it('gives days back to the program after the phone had a wrong date', async () => {
  vi.setSystemTime(new Date(2027, 0, 10, 12, 0))
  let app = await open()
  await app.loadProgram()
  await app.keepPlans(app.program.value, '2027-01-10')
  vi.setSystemTime(new Date(2026, 11, 31, 12, 0))
  app = await open()
  await app.changeProgram(next)
  expect(app.sessions('2026-12-30', '2027-01-01', '2027-01-02')).toEqual(['Easy run', 'Swim', undefined])
})
