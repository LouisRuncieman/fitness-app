// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { decodeLog, encodeDeletion, encodeEntries } from '../log/log'
import { renamed } from '../log/rename'
import { mergeLog } from './merge'

const typed = { id: '1', date: '2026-12-29', logged_at: '2026-12-29T10:00:00.000Z', raw_text: 'Push-ups 3×10', exercise: { name: 'Push-ups', sets: '3', reps: '10' } }
const backup = encodeEntries([typed])
const phone = backup + encodeEntries(renamed([typed]))
const after = (theirs: string) => decodeLog(mergeLog(phone, theirs, '')).entries.map(({ exercise }) => `${exercise!.name} ${exercise!.reps}`)

it('does not take the app’s own renaming for a correction by hand', () => {
  expect(after(backup + encodeDeletion('1'))).toEqual([])
  expect(after(backup + encodeEntries([{ ...typed, raw_text: 'Push-ups 3×20', exercise: { ...typed.exercise, reps: '20' } }]))).toEqual(['Push-ups 20'])
  // The old spelling comes back, and is renamed again when the log is next read.
  expect(after(backup)).toEqual(['Push-ups 10'])
})

it('does not take reading an old entry of only words for one either', () => {
  const words = { id: '1', date: '2026-12-29', logged_at: '2026-12-29T10:00:00.000Z', raw_text: 'Jerk press, 3×5 60kg' }
  const old = encodeEntries([words])
  const now = old + encodeEntries(renamed([words]))
  const names = (theirs: string) => decodeLog(mergeLog(now, theirs, '')).entries.map(({ raw_text }) => raw_text)
  expect(names(old + encodeDeletion('1'))).toEqual([])
  expect(names(old + encodeEntries([{ ...words, raw_text: 'Push Press 3×5 60kg', exercise: { name: 'Push Press', sets: '3', reps: '5', weight: '60' } }]))).toEqual(['Push Press 3×5 60kg'])
})
