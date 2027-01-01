import { describe, expect, it } from 'vitest'
import { createDraft, decodeDraft, encodeDraft } from './draft'

const TUESDAY = '2026-12-29'
const draft = createDraft(TUESDAY, { name: 'Squat' })

describe('drafts', () => {
  it('survive storage, and damaged ones are ignored', () => {
    expect(decodeDraft(encodeDraft(draft, 7))).toEqual({ draft, version: 7 })
    for (const bad of ['', 'null', '{"batch":"a"', '{"text":"x"}']) expect(decodeDraft(bad)).toBeUndefined()
  })

  it('from before the form had fields keep all their text', () => {
    const old = JSON.stringify({ batch: 'a', date: TUESDAY, text: 'Squat 3×5\nRun\nPlank', version: 3 })
    expect(decodeDraft(old)).toMatchObject({ draft: { date: TUESDAY, exercise: { name: 'Squat 3×5', notes: 'Run\nPlank' } }, version: 3 })
  })
})
