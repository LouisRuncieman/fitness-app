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
  /** The circuit it is being added to. */
  circuit?: string
}

/** A planned exercise or whole workout being logged, or a saved entry being changed. */
export interface Editor {
  /** Of the entry that saving writes. */
  id: string
  date: string
  exercise: Exercise
  /** Not in the log yet. */
  isNew?: true
  /** The planned exercise it came from. */
  plan?: Exercise
  /** The whole workout, not one exercise. */
  summary?: true
  /** The watch's summary, if only RPE and notes can be changed. */
  watchText?: string
}

export function decodeEditor(text: string): Editor | undefined {
  try {
    const value = JSON.parse(text) as Partial<Editor> | null
    const isWhole = [value?.id, value?.date, value?.exercise?.name].every((field) => typeof field === 'string')
    return isWhole ? (value as Editor) : undefined
  } catch {
    return undefined
  }
}

export const createDraft = (date: string, exercise: Exercise = { name: '' }, circuit?: string): Draft => ({ batch: crypto.randomUUID(), date, exercise, ...(circuit && { circuit }) })

export const isBlank = ({ exercise }: Draft) => EXERCISE_FIELDS.every((field) => !exercise[field]?.trim())

/** Applies an edit. A draft belongs to the day its first text was typed. */
export const editDraft = (draft: Draft, exercise: Exercise, today: string): Draft =>
  createDraft(isBlank(draft) ? today : draft.date, exercise, draft.circuit)

export const draftEntry = (draft: Draft, now: Date): LogEntry => ({
  ...createEntry(`${draft.batch}-1`, draft.date, now, draft.exercise),
  ...(draft.circuit && { circuit: draft.circuit }),
})

/** Empties a draft that reached the log before the app closed or the form was cleared. */
export const dropSaved = (draft: Draft, seenIds: Set<string>): Draft =>
  seenIds.has(`${draft.batch}-1`) ? createDraft(draft.date) : draft

/** `version` says which of the stored copies is newest. */
export const encodeDraft = (draft: Draft, version: number) => JSON.stringify({ ...draft, version })

export function decodeDraft(text: string): { draft: Draft; version: number } | undefined {
  try {
    const value = JSON.parse(text) as Partial<Draft & { version: number; text: string }> | null
    const { batch, date, exercise, circuit, text: typed, version } = value ?? {}
    if (typeof batch !== 'string' || typeof date !== 'string' || typeof version !== 'number') return undefined
    if (typeof exercise?.name === 'string') return { draft: { batch, date, exercise, ...(typeof circuit === 'string' && { circuit }) }, version }
    if (typeof typed !== 'string') return undefined
    // Up to version 0.0.13 the draft was free text.
    const [name = '', ...rest] = typed.trim().split('\n')
    return { draft: { batch, date, exercise: { name, notes: rest.join('\n') } }, version }
  } catch {
    return undefined
  }
}
