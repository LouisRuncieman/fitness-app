import { describe, expect, it } from 'vitest'
import { alreadySaved, decodeDraft, draftEntries, editDraft, emptyDraft, encodeDraft } from './draft'
import { decodeLog, encodeDeletion, encodeEntries } from './log'

const now = new Date('2026-12-30T00:05:00Z')
const TUESDAY = '2026-12-29'
const WEDNESDAY = '2026-12-30'

describe('drafts', () => {
  it('keep the day they were started, even when finished after midnight', () => {
    let draft = editDraft(emptyDraft(TUESDAY), 'Squat', TUESDAY)
    draft = editDraft(draft, 'Squat\nRun', WEDNESDAY)
    expect(draftEntries(draft, now).map(({ date }) => date)).toEqual([TUESDAY, TUESDAY])
  })

  it('take the current day when started from an empty box', () => {
    expect(editDraft(emptyDraft(TUESDAY), 'Run', WEDNESDAY).date).toBe(WEDNESDAY)
    const cleared = editDraft(editDraft(emptyDraft(TUESDAY), 'x', TUESDAY), '', WEDNESDAY)
    expect(editDraft(cleared, 'Run', WEDNESDAY).date).toBe(WEDNESDAY)
  })

  it('are recognised as saved, including when an entry was then deleted', () => {
    const draft = editDraft(emptyDraft(TUESDAY), 'Squat\nRun', TUESDAY)
    const file = encodeEntries(draftEntries(draft, now))
    expect(alreadySaved(draft, decodeLog(file).seenIds)).toBe(true)
    expect(alreadySaved(draft, decodeLog(file + encodeDeletion(`${draft.batch}-1`)).seenIds)).toBe(true)
  })

  it('are kept when unsaved or only partly written', () => {
    const draft = editDraft(emptyDraft(TUESDAY), 'Squat\nRun', TUESDAY)
    const cut = encodeEntries(draftEntries(draft, now)).slice(0, -5)
    expect(alreadySaved(draft, new Set())).toBe(false)
    expect(alreadySaved(draft, decodeLog(cut).seenIds)).toBe(false)
    expect(alreadySaved(emptyDraft(TUESDAY), new Set())).toBe(false)
  })

  it('do not duplicate entries when saved twice', () => {
    const draft = editDraft(emptyDraft(TUESDAY), 'Squat\nRun', TUESDAY)
    const once = encodeEntries(draftEntries(draft, now))
    expect(decodeLog(once + once).entries).toHaveLength(2)
  })

  it('survive storage, and damaged ones are ignored', () => {
    const draft = editDraft(emptyDraft(TUESDAY), '3×5 "easy"\n', TUESDAY)
    expect(decodeDraft(encodeDraft(draft))).toEqual(draft)
    for (const bad of ['', 'null', '{"batch":"a"', '{"text":"x"}']) expect(decodeDraft(bad)).toBeUndefined()
  })
})
