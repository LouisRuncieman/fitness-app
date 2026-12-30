import { createEntries, type LogEntry } from './log'

/** Text in the box that has not been saved to the log yet. */
export interface Draft {
  /** Entry ids come from this, so saving the same draft twice cannot duplicate entries. */
  batch: string
  /** The day it was started, so finishing after midnight does not move the workout. */
  date: string
  text: string
}

export const emptyDraft = (date: string): Draft => ({ batch: crypto.randomUUID(), date, text: '' })

const isBlank = (draft: Draft) => draft.text.trim() === ''

/** Applies an edit. A draft belongs to the day its first text was typed. */
export function editDraft(draft: Draft, text: string, today: string): Draft {
  return { ...draft, text, date: isBlank(draft) ? today : draft.date }
}

export function draftEntries(draft: Draft, now: Date): LogEntry[] {
  let line = 0
  return createEntries(draft.text, draft.date, now, () => `${draft.batch}-${++line}`)
}

/** True if the app closed after saving this draft but before clearing it. */
export function alreadySaved(draft: Draft, seenIds: Set<string>): boolean {
  const entries = draftEntries(draft, new Date())
  return entries.length > 0 && entries.every(({ id }) => seenIds.has(id))
}

export const encodeDraft = (draft: Draft) => JSON.stringify(draft)

export function decodeDraft(text: string): Draft | undefined {
  try {
    const value = JSON.parse(text) as Partial<Draft> | null
    if (typeof value?.batch !== 'string' || typeof value.date !== 'string' || typeof value.text !== 'string') return undefined
    return { batch: value.batch, date: value.date, text: value.text }
  } catch {
    return undefined
  }
}
