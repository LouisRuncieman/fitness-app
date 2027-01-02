import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseCsv } from '../csv'
import { exportLog, logToCsv } from './export'
import { encodeEntries } from './log'
import { forgetLog } from './storage'

const { filesystem, share } = vi.hoisted(() => ({
  filesystem: { readFile: vi.fn(), writeFile: vi.fn() },
  share: vi.fn(),
}))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA', Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: filesystem,
}))
vi.mock('@capacitor/share', () => ({ Share: { share } }))

const entry = (raw_text: string) => ({ id: raw_text, date: '2026-12-30', logged_at: '2026-12-30T18:00:00.000Z', raw_text })
const entries = ['Run', 'Squat 3×5, 95kg', 'Said "easy"', '=1+1', ' – '].map(entry)

beforeEach(() => {
  vi.resetAllMocks()
  forgetLog()
  filesystem.readFile.mockResolvedValue({ data: encodeEntries(entries) })
  filesystem.writeFile.mockResolvedValue({ uri: 'file:///cache/log.csv' })
})

describe('logToCsv', () => {
  it('quotes commas and quotes, and keeps ×', () => {
    const [header, , squat, said] = logToCsv(entries).split('\r\n')
    expect(header).toBe('\uFEFFid,date,logged_at,raw_text,exercise,sets,reps,weight,time,distance,calories,rpe,notes,original_text,prescribed,changed_plan,session_rpe,circuit')
    expect(squat).toBe('"Squat 3×5, 95kg",2026-12-30,2026-12-30T18:00:00.000Z,"Squat 3×5, 95kg",,,,,,,,,,,,,,')
    expect(said).toContain(',"Said ""easy""",')
  })

  it('reads back exactly as logged', () => {
    const [, ...rows] = parseCsv(logToCsv(entries))
    expect(rows).toEqual(entries.map(({ id, date, logged_at, raw_text }) => [id, date, logged_at, raw_text, ...Array(14).fill('')]))
  })

  it('gives each field its own column', () => {
    const exercise = { name: 'Squat', sets: '3', reps: '5', weight: '95', notes: 'a, b' }
    expect(parseCsv(logToCsv([{ ...entry('x'), exercise }]))[1]!.slice(4)).toEqual(['Squat', '3', '5', '95', '', '', '', '', 'a, b', '', '', '', '', ''])
  })
})

it('puts what was prescribed next to each entry, even if the day was changed later', () => {
  const day = { date: '2026-12-30', session: 'Squat', goal: '3×5', minimum: '', type: 'powerlifting' as const, exercises: [{ name: 'Squat', sets: '3', reps: '5', weight: '95' }] }
  const plans = new Map([['2026-12-30', { day, edited: { ...day, session: 'Run' } }]])
  expect(parseCsv(logToCsv([entry('x')], plans, new Map([['2026-12-30', 7]])))[1]!.slice(-4)).toEqual(['Squat: 3×5; Squat 3×5 95kg', 'Run: 3×5; Squat 3×5 95kg', '7', ''])
})

describe('exportLog', () => {
  it('shares a cached copy of the whole log', async () => {
    expect(await exportLog('2026-12-31')).toEqual({ exported: 5, unreadable: 0 })
    expect(filesystem.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'workout-log-2026-12-31.csv', directory: 'CACHE', data: logToCsv(entries) }),
    )
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file:///cache/log.csv'] }))
  })

  it('shares nothing when the log is empty, and reports damaged lines', async () => {
    filesystem.readFile.mockResolvedValue({ data: '\n{"id":' })
    expect(await exportLog('2026-12-31')).toEqual({ exported: 0, unreadable: 1 })
    expect(share).not.toHaveBeenCalled()
  })

  it('ignores closing the share sheet but not real failures', async () => {
    share.mockRejectedValueOnce(new Error('Share canceled'))
    await expect(exportLog('2026-12-31')).resolves.toMatchObject({ exported: 5 })
    share.mockRejectedValueOnce(new Error('broken'))
    await expect(exportLog('2026-12-31')).rejects.toThrow('broken')
  })
})
