import { describe, expect, it } from 'vitest'
import { createDraft, decodeDraft, draftEntries, dropSaved, editDraft, encodeDraft } from './draft'
import { decodeLog, encodeDeletion, encodeEntries } from './log'

const now = new Date('2026-12-30T00:05:00Z')
const TUESDAY = '2026-12-29'
const WEDNESDAY = '2026-12-30'
const draft = createDraft(TUESDAY, 'Squat\nRun')
const file = encodeEntries(draftEntries(draft, now))

describe('drafts', () => {
  it('keep the day they were started, even when finished after midnight', () => {
    const edited = editDraft(draft, 'Squat\nRun 5km', WEDNESDAY)
    expect(draftEntries(edited, now).map(({ date }) => date)).toEqual([TUESDAY, TUESDAY])
  })

  it('take the current day when started from an empty box', () => {
    expect(editDraft(createDraft(TUESDAY), 'Run', WEDNESDAY).date).toBe(WEDNESDAY)
    expect(editDraft(editDraft(draft, '', WEDNESDAY), 'Run', WEDNESDAY).date).toBe(WEDNESDAY)
  })

  it('do not duplicate entries when saved twice', () => {
    expect(decodeLog(file + file).entries).toHaveLength(2)
  })

  it('never replace a saved entry once edited', () => {
    const edited = editDraft(draft, 'Yoga', TUESDAY)
    const { entries } = decodeLog(file + encodeEntries(draftEntries(edited, now)))
    expect(entries.map(({ raw_text }) => raw_text)).toEqual(['Squat', 'Run', 'Yoga'])
  })

  it('survive storage, and damaged ones are ignored', () => {
    expect(decodeDraft(encodeDraft(draft, 7))).toEqual({ draft, version: 7 })
    for (const bad of ['', 'null', '{"batch":"a"', '{"text":"x"}']) expect(decodeDraft(bad)).toBeUndefined()
  })
})

describe('dropSaved', () => {
  it('leaves an unsaved draft alone', () => {
    expect(dropSaved(draft, new Set())).toBe(draft)
  })

  it('empties a fully saved draft, including when an entry was then deleted', () => {
    expect(dropSaved(draft, decodeLog(file).seenIds).text).toBe('')
    expect(dropSaved(draft, decodeLog(file + encodeDeletion(`${draft.batch}-1`)).seenIds).text).toBe('')
  })

  it('keeps only the lines that were not written', () => {
    const rest = dropSaved(draft, decodeLog(file.slice(0, -5)).seenIds)
    expect(rest).toMatchObject({ text: 'Run', date: TUESDAY })
    expect(rest.batch).not.toBe(draft.batch)
  })
})
