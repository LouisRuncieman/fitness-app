// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { decodeLog, encodeDeletion, encodeEntries, encodePlans, type LogEntry } from '../log/log'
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
  const log = files.get('log.jsonl') + encodeEntries([entry('run', { watch: { kind: 'running', seconds: 900 }, exercise: { name: '', rpe: '6' } }), entry('gone')]) + encodeDeletion('gone') + '\n{"cut'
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
  for (const path of ['before-restore.json', 'log.jsonl', 'profile.json', 'program.json', 'program-backup.json']) {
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
  const { mergeLog } = await open()
  const watch = { kind: 'yoga', seconds: 900 }
  const here = encodeEntries([entry('both', { raw_text: 'mine' }), entry('deleted'), entry('new'), entry('w', { watch: { ...watch, heartRate: 90 } }), entry('gone', { watch })]) + encodeDeletion('deleted') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Mine') }]])
  const there = encodeEntries([entry('both', { raw_text: 'old' }), entry('deleted'), entry('missing'), entry('w', { watch, exercise: { name: '', notes: 'n' } }), entry('gone', { watch })]) + encodeDeletion('gone') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Old') }], ['2026-12-28', { day: day('2026-12-28', 'Older') }]])
  const text = mergeLog(here, there, false)
  const merged = decodeLog(text)
  expect(Object.fromEntries(merged.entries.map(({ id, raw_text, exercise, watch }) => [id, [raw_text, exercise?.notes, watch?.heartRate]]))).toEqual({
    both: ['mine', undefined, undefined],
    missing: ['missing', undefined, undefined],
    w: ['w', 'n', 90],
    new: ['new', undefined, undefined],
  })
  expect([merged.plans.get('2026-12-29')?.day?.session, merged.plans.get('2026-12-28')?.day?.session]).toEqual(['Mine', 'Older'])
  expect(mergeLog(text, there, false)).toBe(text)
  expect(decodeLog(mergeLog(here, there, true)).plans.get('2026-12-29')?.day?.session).toBe('Old')
})

it('takes the newer of two backups, whatever the order', async () => {
  const { mergeLog } = await open()
  const old = encodeEntries([entry('a', { raw_text: 'v1' }), entry('b')]) + encodePlans([['2026-12-29', { day: day('2026-12-29', 'x') }]])
  const newer = old + encodeEntries([entry('a', { raw_text: 'v2' })]) + encodeDeletion('b') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'x'), edited: day('2026-12-29', 'y') }]])
  for (const [first, second] of [[old, newer], [newer, old], [newer, newer]] as const) {
    const { entries, plans } = decodeLog(mergeLog(mergeLog('', first, false), second, false))
    expect([entries.map(({ raw_text }) => raw_text), plans.get('2026-12-29')?.edited?.session]).toEqual([['v2'], 'y'])
  }
})

it('brings back a changed plan where the app has made its own copy', async () => {
  const { mergeLog } = await open()
  const plain = encodePlans([['2026-12-29', { day: day('2026-12-29', 'x') }]])
  const changed = encodePlans([['2026-12-29', { day: day('2026-12-29', 'x'), edited: day('2026-12-29', 'y') }]])
  const editedIn = (text: string) => decodeLog(text).plans.get('2026-12-29')?.edited?.session
  expect(editedIn(mergeLog(plain, changed, false))).toBe('y')
  // Unless it was put back by hand here.
  expect(editedIn(mergeLog(changed + plain, changed, false))).toBeUndefined()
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
  expect(() => parseBackup('{"app":"quarter","version":2}')).toThrow('newer version')
  expect(() => parseBackup('{"app":"quarter","version":1,"savedAt":"x","log":"","profile":"{}","program":"{}"}')).toThrow('damaged')
})
