import { describe, expect, it } from 'vitest'
import { createDraft, decodeDraft, draftEntry, dropSaved, editDraft, encodeDraft } from './draft'
import { decodeLog, encodeDeletion, encodeEntries } from './log'

const now = new Date('2026-12-30T00:05:00Z')
const TUESDAY = '2026-12-29'
const WEDNESDAY = '2026-12-30'
const draft = createDraft(TUESDAY, { name: 'Squat' })
const file = encodeEntries([draftEntry(draft, now)])

describe('drafts', () => {
  it('keep the day they were started, even when finished after midnight', () => {
    expect(draftEntry(editDraft(draft, { name: 'Squats' }, WEDNESDAY), now).date).toBe(TUESDAY)
  })

  it('take the current day when started from an empty form', () => {
    expect(editDraft(createDraft(TUESDAY), { name: 'Run' }, WEDNESDAY).date).toBe(WEDNESDAY)
    expect(editDraft(editDraft(draft, { name: '', sets: ' ' }, WEDNESDAY), { name: 'Run' }, WEDNESDAY).date).toBe(WEDNESDAY)
  })

  it('do not duplicate an entry saved twice, and never replace one once edited', () => {
    const edited = editDraft(draft, { name: 'Yoga' }, TUESDAY)
    const { entries } = decodeLog(file + file + encodeEntries([draftEntry(edited, now)]))
    expect(entries.map(({ raw_text }) => raw_text)).toEqual(['Squat', 'Yoga'])
  })

  it('survive storage, and damaged ones are ignored', () => {
    expect(decodeDraft(encodeDraft(draft, 7))).toEqual({ draft, version: 7 })
    for (const bad of ['', 'null', '{"batch":"a"', '{"text":"x"}']) expect(decodeDraft(bad)).toBeUndefined()
  })

  it('from before the form had fields keep all their text', () => {
    const old = JSON.stringify({ batch: 'a', date: TUESDAY, text: 'Squat 3×5\nRun\nPlank', version: 3 })
    expect(decodeDraft(old)).toMatchObject({ draft: { date: TUESDAY, exercise: { name: 'Squat 3×5', notes: 'Run\nPlank' } }, version: 3 })
  })

  it('are dropped only once saved, including when then deleted', () => {
    expect(dropSaved(draft, new Set())).toBe(draft)
    expect(dropSaved(draft, decodeLog(file).seenIds).exercise.name).toBe('')
    expect(dropSaved(draft, decodeLog(file + encodeDeletion(`${draft.batch}-1`)).seenIds).exercise.name).toBe('')
  })
})
