import { EXERCISE_FIELDS, type Exercise } from './exercise'
import { createEntry, type LogEntry } from './log'

/** An exercise that was still in the form of version 0.0.284 or older. Now it is in the log from the start. */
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

/** A whole workout being logged or changed. Up to version 0.0.284 also an exercise. */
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

export const createDraft = (date: string, exercise: Exercise = { name: '' }): Draft => ({ batch: crypto.randomUUID(), date, exercise })

export const isBlank = ({ exercise }: Draft) => EXERCISE_FIELDS.every((field) => !exercise[field]?.trim())

export const draftEntry = (draft: Draft, now: Date): LogEntry => createEntry(`${draft.batch}-1`, draft.date, now, draft.exercise)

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
    return { draft: { batch, date, exercise: { name, notes: rest.join('\n') } }, version }
  } catch {
    return undefined
  }
}
