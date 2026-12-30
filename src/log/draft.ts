import { createEntries, type LogEntry } from './log'

/** Text in the box that has not been saved to the log yet. */
export interface Draft {
  /**
   * Entry ids come from this. It changes with every edit, so an id always means the same text:
   * retrying a save cannot duplicate an entry, and saving edited text cannot replace one.
   */
  batch: string
  /** The day it was started, so finishing after midnight does not move the workout. */
  date: string
  text: string
}

export const createDraft = (date: string, text = ''): Draft => ({ batch: crypto.randomUUID(), date, text })

/** Applies an edit. A draft belongs to the day its first text was typed. */
export function editDraft(draft: Draft, text: string, today: string): Draft {
  return createDraft(draft.text.trim() === '' ? today : draft.date, text)
}

export function draftEntries(draft: Draft, now: Date): LogEntry[] {
  let line = 0
  return createEntries(draft.text, draft.date, now, () => `${draft.batch}-${++line}`)
}

/** Drops lines that reached the log before a save failed or the app closed. */
export function dropSaved(draft: Draft, seenIds: Set<string>): Draft {
  const entries = draftEntries(draft, new Date())
  const unsaved = entries.filter(({ id }) => !seenIds.has(id))
  if (unsaved.length === entries.length) return draft
  return createDraft(draft.date, unsaved.map(({ raw_text }) => raw_text).join('\n'))
}

/** `version` says which of the stored copies is newest. */
export const encodeDraft = (draft: Draft, version: number) => JSON.stringify({ ...draft, version })

export function decodeDraft(text: string): { draft: Draft; version: number } | undefined {
  try {
    const value = JSON.parse(text) as Partial<Draft & { version: number }> | null
    const { batch, date, text: typed, version } = value ?? {}
    if (typeof batch !== 'string' || typeof date !== 'string') return undefined
    if (typeof typed !== 'string' || typeof version !== 'number') return undefined
    return { draft: { batch, date, text: typed }, version }
  } catch {
    return undefined
  }
}
