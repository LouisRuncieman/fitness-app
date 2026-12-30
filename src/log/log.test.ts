import { describe, expect, it } from 'vitest'
import { createEntries, decodeLog, encodeDeletion, encodeEntries } from './log'

const now = new Date('2026-12-30T18:00:00Z')

function entriesFor(text: string) {
  let id = 0
  return createEntries(text, '2026-12-30', now, () => `id${++id}`)
}

describe('createEntries', () => {
  it('makes one entry per line and keeps the text exactly', () => {
    expect(entriesFor('Squat 3×5 @ 95kg, "easy"\n\n  \r\n  plank 30s ')).toEqual([
      { id: 'id1', date: '2026-12-30', logged_at: '2026-12-30T18:00:00.000Z', raw_text: 'Squat 3×5 @ 95kg, "easy"' },
      { id: 'id2', date: '2026-12-30', logged_at: '2026-12-30T18:00:00.000Z', raw_text: '  plank 30s ' },
    ])
  })

  it('makes nothing from blank text', () => {
    expect(entriesFor(' \n\n')).toEqual([])
  })
})

describe('the log file', () => {
  const entries = entriesFor('Run 5km\nPush-ups 3×20')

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
