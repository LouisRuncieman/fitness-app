// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { decodeLog, encodeDeletion, encodeEntries, encodePlans, type LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'

const { files, shared } = vi.hoisted(() => ({ files: new Map<string, string>(), shared: vi.fn() }))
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
      files.set(path, data)
      return { uri: path }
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
  await app.restoreBackup(app.parseBackup(text))

  app = await open()
  await app.current.loadProgram()
  await app.profiles.loadProfile()
  const { keepPlans } = await import('../log/storage')
  const { entries, plans, unreadable } = await keepPlans(app.current.program.value, '2027-01-03')
  expect(entries).toMatchObject([{ id: 'run', exercise: { rpe: '6' } }])
  expect([plans.get('2026-12-30')?.day?.session, plans.get('2027-01-01')?.day?.session, unreadable]).toEqual(['Easy run', 'Swim', 1])
  expect(app.current.source.value.name).toBe('Mine')
  expect(app.profiles.profile.value.goals).toBe('Win')
  expect([localStorage.getItem('mode'), localStorage.getItem('clock')]).toEqual(['dark', null])
})

it('never takes anything away from a log in use', async () => {
  const { mergeLog } = await open()
  const here = encodeEntries([entry('both', { raw_text: 'mine' }), entry('deleted'), entry('new'), entry('w', { watch: { kind: 'yoga', seconds: 900 } })]) + encodeDeletion('deleted') + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Mine') }]])
  const there = encodeEntries([entry('both', { raw_text: 'old' }), entry('deleted'), entry('missing'), entry('w', { watch: { kind: 'yoga', seconds: 900 }, exercise: { name: '', notes: 'n' } })]) + encodePlans([['2026-12-29', { day: day('2026-12-29', 'Old') }], ['2026-12-28', { day: day('2026-12-28', 'Older') }]])
  const merged = decodeLog(here + mergeLog(here, there))
  expect(merged.entries.map(({ id, raw_text, exercise }) => [id, raw_text, exercise?.notes])).toEqual([
    ['both', 'mine', undefined],
    ['new', 'new', undefined],
    ['w', 'w', 'n'],
    ['missing', 'missing', undefined],
  ])
  expect([merged.plans.get('2026-12-29')?.day?.session, merged.plans.get('2026-12-28')?.day?.session]).toEqual(['Mine', 'Older'])
  expect(mergeLog(here + mergeLog(here, there), there)).toBe('')
})

it('keeps what was replaced, to go back to', async () => {
  const app = await open()
  expect(await app.readBefore()).toBeUndefined()
  await app.profiles.loadProfile()
  await app.profiles.editProfile('goals', 'Before')
  await app.shareBackup()
  const backup = app.parseBackup(files.get('quarter-backup-2026-12-31.json')!)
  await app.restoreBackup({ ...backup, profile: JSON.stringify({ goals: 'After' }) })
  expect(app.profiles.profile.value.goals).toBe('After')
  await app.restoreBackup((await app.readBefore())!)
  expect(app.profiles.profile.value.goals).toBe('Before')
})

it('refuses anything else', async () => {
  const { parseBackup } = await open()
  expect(() => parseBackup('Date,Session')).toThrow('not a Quarter backup')
  expect(() => parseBackup('null')).toThrow('not a Quarter backup')
  expect(() => parseBackup('{"app":"quarter","version":2}')).toThrow('newer version')
  expect(() => parseBackup('{"app":"quarter","version":1,"savedAt":"x","log":"","profile":"{}","program":"{}"}')).toThrow('damaged')
})
