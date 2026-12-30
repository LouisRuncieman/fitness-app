import { EXERCISE_FIELDS, type Exercise } from './exercise'
import { createEntry, type LogEntry } from './log'

/** An exercise in the form that has not been saved to the log yet. */
export interface Draft {
  /**
   * The entry id comes from this. It changes with every edit, so an id always means the same text:
   * retrying a save cannot duplicate an entry, and saving edited text cannot replace one.
   */
  batch: string
  /** The day it was started, so finishing after midnight does not move the workout. */
  date: string
  exercise: Exercise
}

export const createDraft = (date: string, exercise: Exercise = { name: '' }): Draft => ({ batch: crypto.randomUUID(), date, exercise })

export const isBlank = ({ exercise }: Draft) => EXERCISE_FIELDS.every((field) => !exercise[field]?.trim())

/** Applies an edit. A draft belongs to the day its first text was typed. */
export const editDraft = (draft: Draft, exercise: Exercise, today: string): Draft =>
  createDraft(isBlank(draft) ? today : draft.date, exercise)

export const draftEntry = (draft: Draft, now: Date): LogEntry => createEntry(`${draft.batch}-1`, draft.date, now, draft.exercise)

/** Empties a draft that reached the log before the app closed or the form was cleared. */
export const dropSaved = (draft: Draft, seenIds: Set<string>): Draft =>
  seenIds.has(`${draft.batch}-1`) ? createDraft(draft.date) : draft

/** `version` says which of the stored copies is newest. */
export const encodeDraft = (draft: Draft, version: number) => JSON.stringify({ ...draft, version })

export function decodeDraft(text: string): { draft: Draft; version: number } | undefined {
  try {
    const value = JSON.parse(text) as Partial<Draft & { version: number; text: string }> | null
    const { batch, date, exercise, text: typed, version } = value ?? {}
    if (typeof batch !== 'string' || typeof date !== 'string' || typeof version !== 'number') return undefined
    if (typeof exercise?.name === 'string') return { draft: { batch, date, exercise }, version }
    if (typeof typed !== 'string') return undefined
    // Up to version 0.0.13 the draft was free text.
    const [name = '', ...rest] = typed.trim().split('\n')
    return { draft: createDraft(date, { name, notes: rest.join('\n') }), version }
  } catch {
    return undefined
  }
}
