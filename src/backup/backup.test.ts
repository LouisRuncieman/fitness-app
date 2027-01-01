// @vitest-environment happy-dom
import { encodeBody, encodeNights } from '../log/log'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addLater, mergeLog } from './merge'
import { decodeLog, encodeDeletion, encodeEffort, encodeSkipped, encodeEntries, encodePlans, type LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'

const { files, shared, failing } = vi.hoisted(() => ({ files: new Map<string, string>(), shared: vi.fn(), failing: { path: '', cut: false } }))
vi.mock('@capacitor/share', () => ({ Share: { share: shared } }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: {
    async readFile({ path }: { path: string }) {
      if (!files.has(path)) throw new Error('File does not exist.')
      return { data: files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      if (path === failing.path) {
        if (failing.cut) files.set(path, data.slice(0, data.length / 2))
        throw new Error('No space')
      }
      files.set(path, data)
      return { uri: path }
    },
    async deleteFile({ path }: { path: string }) {
      if (!files.delete(path)) throw new Error('File does not exist.')
    },
    async appendFile({ path, data }: { path: string; data: string }) {
      files.set(path, (files.get(path) ?? '') + data)
    },
  },
}))

const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'
const entry = (id: string, more: Partial<LogEntry> = {}): LogEntry => ({ id, date: '2026-12-30', logged_at: '', raw_text: id, ...more })
const day = (date: string, session: string): ProgramDay => ({ date, session, goal: 'g', minimum: 'm', type: 'yoga', effort: 1, exercises: [] })

/** As after the app has been closed. */
async function open() {
  vi.resetModules()
  return { ...(await import('./backup')), current: await import('../program/current'), profiles: await import('../profile/profile') }
}

beforeEach(() => {
  files.clear()
  localStorage.clear()
  failing.path = ''
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 12, 0), toFake: ['Date'] })
})

it('brings everything back on a new phone', async () => {
  let app = await open()
  await app.current.changeProgram({ name: 'Mine', csv: `${HEADER}\n2027-01-01,Fri,Swim,g,m,conditioning,2\n2027-01-02,Sat,Bike,g,m,conditioning,2` })
  await app.profiles.loadProfile()
  await app.profiles.editProfile('goals', 'Win')
  const log = files.get('log.jsonl') + encodeEffort('2026-12-30', 7) + encodeEntries([entry('run', { watch: { kind: 'running', seconds: 900 }, exercise: { name: '', rpe: '6' } }), entry('gone')]) + encodeDeletion('gone') + '\n{"cut'
  files.set('log.jsonl', log)
  localStorage.setItem('mode', 'dark')
  localStorage.setItem('clock', 'x')
  await app.shareBackup()
  expect(app.lastBackup()).toBe('2026-12-31')
  const text = files.get('quarter-backup-2026-12-31.json')!

  // A few days later, and the app has already been opened: the watch's workouts and the built-in plans are there.
  files.clear()
  localStorage.clear()
  vi.setSystemTime(new Date(2027, 0, 3, 12, 0))
  app = await open()
  files.set('log.jsonl', encodeEntries([entry('run', { watch: { kind: 'running', seconds: 900 } })]))
  await app.startRestore(app.parseBackup(text))
  // The app logs something while it is closing, and then every write fails halfway once.
  files.set('log.jsonl', files.get('log.jsonl') + encodeEntries([entry('late')]))
  for (const path of ['before-restore.json', 'restore-next.json', 'restore.json', 'log.jsonl', 'profile.json', 'program.json', 'program-backup.json']) {
    app = await open()
    Object.assign(failing, { path, cut: true })
    await expect(app.finishRestore()).rejects.toThrow('No space')
  }
  failing.path = ''
  expect(await app.finishRestore()).toBe(true)
  expect(await app.finishRestore()).toBe(false)

  app = await open()
  await app.current.loadProgram()
  await app.profiles.loadProfile()
  const { keepPlans } = await import('../log/storage')
  const { entries, plans, unreadable } = await keepPlans(app.current.program.value, '2027-01-03')
  expect(entries).toMatchObject([{ id: 'run', exercise: { rpe: '6' } }, { id: 'late' }])
  expect([plans.get('2026-12-30')?.day?.session, plans.get('2027-01-01')?.day?.session, unreadable]).toEqual(['Easy run', 'Swim', 1])
  expect(app.current.source.value.name).toBe('Mine')
  expect(app.profiles.profile.value.goals).toBe('Win')
  expect([localStorage.getItem('mode'), localStorage.getItem('clock')]).toEqual(['dark', null])
})

it('writes the log again if that was cut short', async () => {
  let app = await open()
  files.set('log.jsonl', encodeEntries([entry('a'), entry('b', { raw_text: 'old' }), entry('b', { raw_text: 'new é' })]))
  await app.shareBackup()
  files.delete('log.jsonl')
  await app.startRestore(app.parseBackup(files.get('quarter-backup-2026-12-31.json')!))
  Object.assign(failing, { path: 'log.jsonl', cut: true })
  await expect(app.finishRestore()).rejects.toThrow('No space')
  failing.path = ''
  app = await open()
  await app.finishRestore()
  expect(decodeLog(files.get('log.jsonl')!).entries.map(({ raw_text }) => raw_text)).toEqual(['a', 'new é'])
})

it('never takes anything away from a log in use', async () => {
  const watch = { kind: 'yoga', seconds: 900 }
  const here = encodeEntries([entry('both', { raw_text: 'mine' }), entry('deleted'), entry('new'), entry('w', { raw_text: 'rich', watch: { ...watch, heartRate: 90 } }), entry('gone', { watch })]) + encodeDeletion('deleted') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Mine') }]])
  const there = encodeEntries([entry('both', { raw_text: 'old' }), entry('deleted'), entry('missing'), entry('w', { watch, exercise: { name: '', notes: 'n' } }), entry('gone', { watch })]) + encodeDeletion('gone') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Old') }], ['2026-12-28', { day: day('2026-12-28', 'Older') }]])
  const text = mergeLog(here, there, '')
  const merged = decodeLog(text)
  expect(Object.fromEntries(merged.entries.map(({ id, raw_text, exercise, watch }) => [id, [raw_text, exercise?.notes, watch?.heartRate]]))).toEqual({
    both: ['mine', undefined, undefined],
    missing: ['missing', undefined, undefined],
    w: ['rich', 'n', 90],
    new: ['new', undefined, undefined],
  })
  expect([merged.plans.get('2026-12-29')?.day?.session, merged.plans.get('2026-12-28')?.day?.session]).toEqual(['Old', 'Older'])
  expect(decodeLog(mergeLog(text, there, '')).entries).toEqual(merged.entries)
})

it('takes the later version from a backup', () => {
  const old = encodeEntries([entry('a', { raw_text: 'v1' })])
  const newer = old + encodeEntries([entry('a', { raw_text: 'v2' })])
  // Edited here as well, so only the order of the versions tells which one is later.
  const here = old + encodeEntries([entry('a', { raw_text: 'v2' }), entry('a', { raw_text: 'v3' })])
  const there = here + encodeEntries([entry('a', { raw_text: 'v4' })])
  const result = (ours: string, theirs: string) => decodeLog(mergeLog(ours, theirs, '')).entries.map(({ raw_text }) => raw_text)
  expect([result(old, newer), result(here, there), result(there, here)]).toEqual([['v2'], ['v4'], ['v4']])
})

it('takes the newer of two backups, whatever the order', async () => {
  const old = encodeEntries([entry('a', { raw_text: 'v1' }), entry('b')]) + encodePlans([['2026-12-29', { day: day('2026-12-29', 'x') }]])
  const newer = old + encodeEntries([entry('a', { raw_text: 'v2' })]) + encodeDeletion('b') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'x'), edited: day('2026-12-29', 'y') }]])
  for (const [first, second] of [[old, newer], [newer, old], [newer, newer]] as const) {
    const { entries, plans } = decodeLog(mergeLog(mergeLog('', first, ''), second, ''))
    expect([entries.map(({ raw_text }) => raw_text), plans.get('2026-12-29')?.edited?.session]).toEqual([['v2'], 'y'])
  }
})

it('brings back a changed plan where the app has made its own copy', async () => {
  const plain = encodePlans([['2026-12-29', { day: day('2026-12-29', 'x') }]])
  const changed = encodePlans([['2026-12-29', { day: day('2026-12-29', 'x'), edited: day('2026-12-29', 'y') }]])
  const editedIn = (text: string) => decodeLog(text).plans.get('2026-12-29')?.edited?.session
  expect(editedIn(mergeLog(plain, changed, ''))).toBe('y')
  // Unless it was put back by hand here.
  expect(editedIn(mergeLog(changed + plain, changed, ''))).toBeUndefined()
})

const HEAD = (date: string, session: string) => `${HEADER}\n${date},${new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })},${session},g,m,yoga,1`

/** Restores backups one after the other on a new phone, which is used in between. Returns each past day's plan, and the log. */
async function restoreInTurn(...backups: string[]) {
  files.clear()
  files.set('log.jsonl', encodeEntries([entry('w', { logged_at: 'later', watch: { kind: 'yoga', seconds: 900 } })]))
  let result: unknown
  for (const text of backups) {
    let app = await open()
    await app.startRestore(app.parseBackup(text))
    await app.finishRestore()
    app = await open()
    await app.current.loadProgram()
    const { keepPlans } = await import('../log/storage')
    const { entries, plans } = await keepPlans(app.current.program.value, '2027-01-06')
    const past = [...plans.values()].flatMap(({ day, edited }) => edited ?? day ?? []).sort((a, b) => a.date.localeCompare(b.date))
    result = { days: past.map(({ date, session }) => `${date} ${session}`), log: entries.map(({ id, raw_text, exercise }) => [id, raw_text, exercise?.notes]) }
  }
  return result
}

it('gives the same after a newer backup, whatever was restored before', async () => {
  const rows = (session: string) => ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-07'].map((date) => HEAD(date, session).split('\n')[1]).join('\n')
  let app = await open()
  const { keepPlans, savePlan, addEntries, deleteEntry } = await import('../log/storage')
  const at = async (dayOfMonth: number) => {
    vi.setSystemTime(new Date(2027, 0, dayOfMonth, 12, 0))
    await keepPlans(app.current.program.value, `2027-01-0${dayOfMonth}`)
  }
  const back = async () => {
    await app.shareBackup()
    return [...files].filter(([path]) => path.startsWith('quarter-backup')).sort().at(-1)![1]
  }
  vi.setSystemTime(new Date(2027, 0, 1, 12, 0))
  await app.current.changeProgram({ name: 'A', csv: `${HEADER}\n${rows('A')}` })
  const watch = { kind: 'yoga', seconds: 900 }
  await at(2)
  await addEntries([entry('w', { watch }), entry('w', { watch, exercise: { name: '', notes: '1' } }), entry('x'), entry('y')])
  const old = await back()
  await savePlan('2027-01-03', undefined, day('2027-01-03', 'Changed'))
  await at(4)
  await app.current.changeProgram({ name: 'B', csv: `${HEADER}\n${rows('B')}` })
  await addEntries([entry('w', { watch, exercise: { name: '', notes: '2' } }), entry('x', { raw_text: 'new x' })])
  await deleteEntry('y')
  await at(5)
  const newer = await back()
  await app.current.changeProgram(app.current.previous.value!)
  await deleteEntry('w')
  const newest = await back()
  vi.setSystemTime(new Date(2027, 0, 6, 12, 0))

  const expected = await restoreInTurn(newer)
  expect(expected).toEqual({
    days: ['2026-12-29 Squat', '2026-12-30 Easy run', '2026-12-31 Upper + core', '2027-01-01 A', '2027-01-02 A', '2027-01-03 Changed', '2027-01-04 B', '2027-01-05 B'],
    log: [['w', 'w', '2'], ['x', 'new x', undefined]],
  })
  for (const order of [[old, newer], [newer, newer], [old, newer, old, newer]]) expect(await restoreInTurn(...order)).toEqual(expected)
  // The older one adds nothing to the newer one.
  expect(((await restoreInTurn(newer, old)) as typeof expected & { log: unknown }).log).toEqual((expected as { log: unknown }).log)
  const last = await restoreInTurn(newest)
  expect((last as { log: unknown }).log).toEqual([['x', 'new x', undefined]])
  for (const order of [[old, newest], [old, newer, newest]]) expect(await restoreInTurn(...order)).toEqual(last)
})

it('keeps the plans of a program that was only used for a while', async () => {
  let app = await open()
  vi.setSystemTime(new Date(2027, 0, 1, 12, 0))
  await app.current.changeProgram({ name: 'A', csv: `${HEAD('2027-01-01', 'A')}\n${HEAD('2027-01-02', 'A').split('\n')[1]}` })
  vi.setSystemTime(new Date(2027, 0, 3, 12, 0))
  app = await open()
  await app.current.loadProgram()
  await app.current.changeProgram(app.current.previous.value!)
  await app.shareBackup()
  vi.setSystemTime(new Date(2027, 0, 6, 12, 0))
  const { days } = (await restoreInTurn(files.get('quarter-backup-2027-01-03.json')!)) as { days: string[] }
  expect(days.filter((text) => /2027-01-0[125]/.test(text))).toEqual(['2027-01-01 A', '2027-01-02 A', '2027-01-05 Upper + core'])
})

it('takes no built-in plans over, even if something was logged before the restore', async () => {
  let app = await open()
  vi.setSystemTime(new Date(2027, 0, 1, 12, 0))
  await app.current.changeProgram({ name: 'Mine', csv: `${HEAD('2027-01-01', 'Mine')}\n${HEAD('2027-01-05', 'Mine').split('\n')[1]}\n${HEAD('2027-01-06', 'Mine').split('\n')[1]}` })
  vi.setSystemTime(new Date(2027, 0, 3, 12, 0))
  app = await open()
  await app.shareBackup()
  const text = files.get('quarter-backup-2027-01-03.json')!
  vi.setSystemTime(new Date(2027, 0, 6, 12, 0))
  for (const extra of [
    [entry('w', { date: '2027-01-05', watch: { kind: 'yoga', seconds: 900 }, exercise: { name: '', rpe: '5' } })],
    [entry('typed', { date: '2027-01-06' })],
    [entry('w', { date: '2027-01-06', watch: { kind: 'yoga', seconds: 900 } })],
  ]) {
    files.clear()
    files.set('log.jsonl', encodeEntries(extra))
    app = await open()
    await app.startRestore(app.parseBackup(text))
    await app.finishRestore()
    app = await open()
    await app.current.loadProgram()
    const { keepPlans } = await import('../log/storage')
    const { plans, entries } = await keepPlans(app.current.program.value, '2027-01-06')
    if (extra[0]!.watch) expect(app.current.mergePlans(app.current.program.value, plans).at(-1)?.session).toBe('Mine')
    const sessions = [...plans].map(([date, { day }]) => `${date} ${day?.session}`).filter((text) => text >= '2027' && text < '2027-01-06')
    expect([sessions.sort(), entries.map(({ id }) => id)]).toEqual([['2027-01-01 Mine', '2027-01-05 Mine'], [extra[0]!.id]])
  }
})

it('keeps the later numbers of the watch, and notes added before a late reading', () => {
  const early = encodeEntries([entry('w', { logged_at: '1', raw_text: '20', watch: { kind: 'running', seconds: 1200 } })])
  const late = encodeEntries([entry('w', { logged_at: '2', raw_text: '45', watch: { kind: 'running', seconds: 2700 } })])
  for (const [here, there] of [[early + late, early], [early, early + late]] as const) {
    expect(decodeLog(mergeLog(here, there, '')).entries[0]?.watch?.seconds).toBe(2700)
  }
  const noted = encodeEntries([entry('w', { watch: { kind: 'running', seconds: 1200 }, exercise: { name: '', notes: 'n' } }), entry('x', { watch: { kind: 'yoga', seconds: 900 } })]) + encodeDeletion('x')
  const again = encodeEntries([entry('w', { watch: { kind: 'running', seconds: 1200 } }), entry('x', { watch: { kind: 'yoga', seconds: 900 } }), entry('typed')])
  expect(decodeLog(addLater(noted, again)).entries.map(({ id, exercise }) => [id, exercise?.notes])).toEqual([['w', 'n'], ['typed', undefined]])
})

it('keeps the notes of both sides on one workout', () => {
  const watch = { kind: 'yoga', seconds: 900 }
  const there = encodeEntries([entry('w', { watch, exercise: { name: '', rpe: '5', notes: 'long' } })])
  const here = encodeEntries([entry('w', { watch, exercise: { name: '', rpe: '6' } })])
  expect(decodeLog(mergeLog(here, there, '')).entries[0]?.exercise).toEqual({ name: '', rpe: '6', notes: 'long' })
  // Taken out on purpose since the backup.
  expect(decodeLog(mergeLog(there + here, there, '')).entries[0]?.exercise).toEqual({ name: '', rpe: '6' })
})

it('keeps the latest session RPE of each side', () => {
  const [there, here] = [encodeEffort('2026-12-30', 5) + encodeEffort('2026-12-31', 5), encodeEffort('2026-12-31', 8)]
  expect([...decodeLog(mergeLog(here, there, '')).efforts]).toEqual([['2026-12-30', 5], ['2026-12-31', 8]])
  expect(decodeLog(mergeLog(there + encodeEffort('2026-12-30', undefined), there, '')).efforts.has('2026-12-30')).toBe(false)
})

it('keeps what was crossed off, and an undo since the backup', () => {
  const skip = (date: string, texts: string[]) => encodeSkipped(date, texts)
  const there = skip('2026-12-30', ['Row']) + skip('2026-12-31', ['Dips'])
  const skipped = (here: string) => [...decodeLog(mergeLog(here, there, '')).skipped].sort()
  expect(skipped('')).toEqual([['2026-12-30', ['Row']], ['2026-12-31', ['Dips']]])
  expect(skipped(there + skip('2026-12-30', []))).toEqual([['2026-12-30', []], ['2026-12-31', ['Dips']]])
  // Merged again with the same backup, nothing changes.
  expect(skipped(mergeLog(there, there, ''))).toEqual(skipped(there))
})

it('keeps the fuller numbers of the watch', () => {
  const watch = { kind: 'running', seconds: 900 }
  const poor = encodeEntries([entry('w', { watch })])
  const rich = encodeEntries([entry('w', { raw_text: 'rich', watch: { ...watch, heartRate: 150 } })])
  const noted = encodeEntries([entry('w', { watch, exercise: { name: '', notes: 'n' } })])
  for (const [here, there, notes] of [[poor, rich, undefined], [rich, poor, undefined], [rich, noted, 'n'], [noted, rich, 'n']] as const) {
    const [result] = decodeLog(mergeLog(here, there, '')).entries
    expect([result?.watch?.heartRate, result?.exercise?.notes]).toEqual([150, notes])
  }
})

it('gives past rest days no sessions from an old program', async () => {
  let app = await open()
  await app.current.changeProgram({ name: 'Old', csv: `${HEADER}\n2027-01-01,Fri,Old,g,m,yoga,1\n2027-01-05,Tue,Old,g,m,yoga,1` })
  await app.shareBackup()
  await app.current.changeProgram({ name: 'New', csv: `${HEADER}\n2027-01-02,Sat,New,g,m,yoga,1\n2027-01-05,Tue,New,g,m,yoga,1` })
  vi.setSystemTime(new Date(2027, 0, 4, 12, 0))
  app = await open()
  await app.startRestore(app.parseBackup(files.get('quarter-backup-2026-12-31.json')!))
  await app.finishRestore()
  app = await open()
  await app.current.loadProgram()
  const { keepPlans } = await import('../log/storage')
  const { plans } = await keepPlans(app.current.program.value, '2027-01-04')
  expect(app.current.mergePlans(app.current.program.value, plans).filter(({ date }) => date > '2026-12-31').map(({ date, session }) => `${date} ${session}`)).toEqual(['2027-01-02 New', '2027-01-05 Old'])
})

it('goes back to how it was, even from a damaged program', async () => {
  let app = await open()
  await app.shareBackup()
  const backup = { ...app.parseBackup(files.get('quarter-backup-2026-12-31.json')!), profile: JSON.stringify({ goals: 'After' }), settings: { mode: 'dark' } }
  await app.profiles.loadProfile()
  await app.profiles.editProfile('goals', 'Before')
  files.set('program.json', 'broken')
  files.set('program-backup.json', 'broken')
  expect(await app.readBefore()).toBeUndefined()
  // The second time changes nothing, so there is still the same to go back to.
  for (let time = 0; time < 2; time++) {
    app = await open()
    await app.startRestore(backup)
    await app.finishRestore()
  }
  expect([JSON.parse(files.get('profile.json')!).goals, localStorage.getItem('mode')]).toEqual(['After', 'dark'])
  app = await open()
  await app.startUndo((await app.readBefore())!)
  await app.finishRestore()
  expect([JSON.parse(files.get('profile.json')!).goals, localStorage.getItem('mode'), files.get('program.json')]).toEqual(['Before', null, 'broken'])
})

it('changes nothing if it cannot be written down', async () => {
  const app = await open()
  await app.shareBackup()
  const before = new Map(files)
  Object.assign(failing, { path: 'restore.json', cut: true })
  await expect(app.startRestore(app.parseBackup(files.get('quarter-backup-2026-12-31.json')!))).rejects.toThrow('No space')
  expect(files.get('restore.json')).toBeUndefined()
  // Closed while writing it down.
  files.set('restore.json', '{"log":{"bef')
  expect(await app.finishRestore()).toBe(false)
  before.set('log.jsonl', files.get('log.jsonl')!)
  expect(files).toEqual(before)
})

it('refuses anything else', async () => {
  const { parseBackup } = await open()
  expect(() => parseBackup('Date,Session')).toThrow('not a Quarter backup')
  expect(() => parseBackup('null')).toThrow('not a Quarter backup')
  expect(() => parseBackup('{"app":"quarter","version":3}')).toThrow('newer version')
})

describe('one damaged part', () => {
  const PROGRAM = JSON.stringify({ current: { name: 'Mine', csv: `${HEADER}\n2027-01-02,Sat,Swim,g,m,conditioning,2` }, from: '' })
  const good = { app: 'quarter', version: 1, savedAt: '2026-12-31T12:00:00Z', log: '', profile: '{}', program: PROGRAM, settings: {} }

  it('refuses a backup with any one part damaged', async () => {
    const { parseBackup } = await open()
    expect(parseBackup(JSON.stringify(good))).toMatchObject({ profile: '{}' })
    for (const damage of [{ profile: '{"goals":' }, { program: '{}' }, { log: null }, { profile: 5 }, { savedAt: 5 }]) {
      expect(() => parseBackup(JSON.stringify({ ...good, ...damage })), JSON.stringify(damage)).toThrow('damaged')
    }
  })

  it.each([
    ['profile', { profile: null }],
    ['program', { program: null }],
  ] as const)('still backs up the log beside a damaged %s, and leaves that of the phone alone at a restore', async (name, missing) => {
    files.set('log.jsonl', encodeEntries([entry('mine')])).set('profile.json', '{}').set('program.json', PROGRAM)
    files.set(`${name}.json`, '{"cut').set(`${name}-backup.json`, '{"cut')
    let app = await open()
    expect(await app.shareBackup()).toEqual({ isSent: true, missing: [name] })
    // It is not a whole one, so it does not count as the last.
    expect(app.lastBackup()).toBeNull()
    const text = files.get('quarter-backup-2026-12-31.json')!
    expect(JSON.parse(text)).toMatchObject({ version: 2, log: expect.stringContaining('mine'), ...missing })

    files.clear()
    files.set('profile.json', '{"goals":"Here"}').set('program.json', PROGRAM.replace('Mine', 'Here'))
    app = await open()
    await app.startRestore(app.parseBackup(text))
    expect(await app.finishRestore()).toBe(true)
    expect(files.get('log.jsonl')).toContain('mine')
    expect(files.get(`${name}.json`)).toContain('Here')
    // Nothing was changed since, so restoring again still goes back to how it was at first.
    app = await open()
    await app.startRestore(app.parseBackup(text))
    await app.finishRestore()
    expect((await app.readBefore())!.files[`${name === 'profile' ? 'program' : 'profile'}.json`]).toContain('Here')
    expect(files.get(`${name === 'profile' ? 'program' : 'profile'}.json`)).not.toContain('Here')
  })
})

it('does not count a backup that was not shared, and leaves no plan behind after a restore', async () => {
  const app = await open()
  shared.mockRejectedValueOnce(new Error('Share canceled'))
  expect(await app.shareBackup()).toEqual({ isSent: false, missing: [] })
  expect(app.lastBackup()).toBeNull()
  await app.startRestore(app.parseBackup(files.get('quarter-backup-2026-12-31.json')!))
  // Something is logged after it was written down, so there are two plans.
  files.set('log.jsonl', (files.get('log.jsonl') ?? '') + encodeEntries([entry('late')]))
  await app.finishRestore()
  expect([...files.keys()].filter((path) => path.startsWith('restore'))).toEqual([])
})

it('brings the nights along', () => {
  const night = (asleep: number) => ({ asleep, from: 'a', to: 'b' })
  const here = encodeNights([['2026-12-30', night(400)]])
  const there = encodeNights([['2026-12-01', night(300)]])
  const merged = decodeLog(mergeLog(here, there, ''))
  expect([[...merged.nights.keys()].sort(), merged.unreadable]).toEqual([['2026-12-01', '2026-12-30'], 0])
  // Known on both sides: nothing about it is lost.
  const both = mergeLog(encodeNights([['2026-12-30', { ...night(400), hrv: 50 }]]), encodeNights([['2026-12-30', { ...night(390), pulse: 51 }]]), '')
  expect(decodeLog(both).nights.get('2026-12-30')).toEqual({ ...night(400), hrv: 50, pulse: 51 })
  const older = encodeNights([['2026-12-30', night(300)]])
  const newer = older + encodeNights([['2026-12-30', night(460)]])
  expect(decodeLog(mergeLog(older, newer, '')).nights.get('2026-12-30')!.asleep).toBe(460)
})

it('brings what Garmin said along, from both sides', () => {
  const here = encodeBody([['2026-12-30', { battery: 80 }]])
  const there = encodeBody([['2026-12-30', { stress: 30 }], ['2026-12-01', { battery: 70 }]])
  expect(Object.fromEntries(decodeLog(mergeLog(here, there, '')).body)).toEqual({ '2026-12-30': { battery: 80, stress: 30 }, '2026-12-01': { battery: 70 } })
  expect(decodeLog(addLater(here, there)).body.get('2026-12-30')).toEqual({ battery: 80, stress: 30 })
})
