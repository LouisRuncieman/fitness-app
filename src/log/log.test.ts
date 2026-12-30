import { describe, expect, it } from 'vitest'
import { createEntry, decodeLog, editEntry, encodeDeletion, encodeEntries } from './log'

const now = new Date('2026-12-30T18:00:00Z')

const entry = (id: string, name: string) => createEntry(id, '2026-12-30', now, { name })

describe('entries', () => {
  it('keep the fields and a readable line', () => {
    expect(createEntry('a', '2026-12-30', now, { name: ' Squat ', sets: '3', reps: '5', weight: '95', rpe: '7', notes: ' ', time: '' })).toEqual({
      id: 'a',
      date: '2026-12-30',
      logged_at: '2026-12-30T18:00:00.000Z',
      raw_text: 'Squat 3×5 95kg · RPE 7',
      exercise: { name: 'Squat', sets: '3', reps: '5', weight: '95', rpe: '7' },
    })
  })

  it('can be edited in place, but the watch keeps its own summary', () => {
    const edited = editEntry(entry('a', 'Squat'), { name: 'Squat', weight: '100' })
    expect(decodeLog(encodeEntries([entry('a', 'Squat'), entry('b', 'Run')]) + encodeEntries([edited])).entries).toEqual([edited, entry('b', 'Run')])
    const old = { id: 'o', date: '', logged_at: '', raw_text: 'Squat 3x5 @ 90kg' }
    expect(editEntry(old, { name: 'Squat', sets: '3', reps: '5', weight: '90' })).toBe(old)
    const changed = editEntry(old, { name: 'Squat', weight: '95' })
    expect(editEntry(changed, { name: 'Squat', weight: '96' })).toMatchObject({ raw_text: 'Squat 96kg', original_text: 'Squat 3x5 @ 90kg' })
    const run = { ...entry('w', ''), raw_text: 'Run · 20:00', watch: { kind: 'running', seconds: 1200 } }
    expect(editEntry(run, { name: '', rpe: '6' })).toMatchObject({ raw_text: 'Run · 20:00', exercise: { rpe: '6' } })
  })
})

describe('the log file', () => {
  const entries = [entry('id1', 'Run'), entry('id2', 'Push-ups')]

  it('reads back what was written, in order', () => {
    expect(decodeLog(encodeEntries(entries))).toMatchObject({ entries, unreadable: 0 })
    expect(decodeLog('')).toMatchObject({ entries: [], unreadable: 0 })
  })

  it('leaves out deleted entries', () => {
    expect(decodeLog(encodeEntries(entries) + encodeDeletion('id1')).entries).toEqual([entries[1]])
  })

  it('survives a line cut short, and counts it', () => {
    const cut = encodeEntries([entries[0]!]).slice(0, -10)
    expect(decodeLog(cut + encodeEntries([entries[1]!]))).toMatchObject({ entries: [entries[1]], unreadable: 1 })
    expect(decodeLog('\nnull\n5\n{"id":1}').unreadable).toBe(3)
  })
})
