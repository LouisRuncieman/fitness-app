import type { LogEntry } from '../log/log'
import { describe, expect, it } from 'vitest'
import { decodeLog, editEntry, encodeDeletion, encodeEntries } from '../log/log'
import { renamed } from '../log/rename'
import { counts } from './activity'
import { dayProgress, formatDuration, newEntries, summaryStats, withKnownIds, workoutEntry, type WatchWorkout } from './workout'

/** On the day of the run in every time zone. */
const NOON = new Date(2026, 11, 30, 12).toISOString()
const now = new Date(2026, 11, 30, 18)
const run: WatchWorkout = { kind: 'running', start: NOON, seconds: 1651, metres: 5018, heartRate: 151.6 }
const entry = (change: Partial<WatchWorkout> = {}) => workoutEntry({ ...run, ...change }, counts, now)!

describe('workoutEntry', () => {
  it('sums up a run', () => {
    expect(entry()).toEqual({
      id: `watch-${NOON}`,
      date: '2026-12-30',
      logged_at: now.toISOString(),
      raw_text: 'Run 5.02 km · 27:31 · 5:29/km · avg HR 152',
      watch: { kind: 'running', seconds: 1651, metres: 5018, heartRate: 152 },
    })
  })

  it('keeps only time and heart rate for lifting', () => {
    const lifting = entry({ kind: 'strengthTraining', seconds: 3900, metres: 400, heartRate: 118 })
    expect(lifting.raw_text).toBe('Strength · 1:05:00 · avg HR 118')
    expect(lifting.watch).toEqual({ kind: 'strengthTraining', seconds: 3900, heartRate: 118 })
  })

  it('manages without distance or heart rate', () => {
    expect(workoutEntry({ kind: 'running', start: run.start, seconds: 900 }, counts, now)!.raw_text).toBe('Run · 15:00')
  })

  it('leaves out walking and unknown kinds', () => {
    for (const kind of ['walking', 'golf', 'toString']) expect(entry({ kind })).toBeUndefined()
  })
})

it('formatDuration never shows 60 seconds', () => {
  expect([59.6, 329.8, 3599.7].map(formatDuration)).toEqual(['1:00', '5:30', '1:00:00'])
})

describe('newEntries', () => {
  const partial = workoutEntry({ kind: 'running', start: run.start, seconds: 1651 }, counts, now)!

  it('logs each workout once', () => {
    expect(newEntries([entry()], decodeLog(''))).toHaveLength(1)
    expect(newEntries([entry()], decodeLog(encodeEntries([entry()])))).toEqual([])
  })

  it('does not bring back a deleted workout', () => {
    expect(newEntries([entry()], decodeLog(encodeEntries([entry()]) + encodeDeletion(entry().id)))).toEqual([])
  })

  it('fills in details that arrive later, and never drops any', () => {
    const log = encodeEntries([partial])
    expect(newEntries([entry()], decodeLog(log))).toEqual([entry()])
    expect(decodeLog(log + encodeEntries([entry()])).entries).toEqual([entry()])
    expect(newEntries([partial], decodeLog(encodeEntries([entry()])))).toEqual([])
    // The same number of details, but not the same ones.
    expect(newEntries([entry({ metres: 0 })], decodeLog(encodeEntries([entry({ heartRate: 0 })])))).toEqual([])
  })

  it('follows a kind corrected in the watch app', () => {
    const lifting = entry({ kind: 'strengthTraining' })
    expect(newEntries([lifting], decodeLog(encodeEntries([entry()])))).toEqual([lifting])
  })

  it('keeps the RPE and notes the user added', () => {
    const noted = { ...partial, exercise: { name: '', rpe: '6' } }
    expect(newEntries([entry()], decodeLog(encodeEntries([noted])))).toEqual([{ ...entry(), exercise: noted.exercise }])
  })

  it('keeps the day of a workout that is read again in another time zone', () => {
    const logged = { ...partial, date: '2026-12-29' }
    expect(newEntries([entry()], decodeLog(encodeEntries([logged])))).toEqual([{ ...entry(), date: '2026-12-29' }])
  })

  it('adds a repeated workout once', () => {
    expect(newEntries([partial, entry()], decodeLog(''))).toEqual([entry()])
  })
})

it('summaryStats lists what is known', () => {
  const list = (entry: Parameters<typeof summaryStats>[0]) => summaryStats(entry).map(({ value, unit = '' }) => value + unit)
  expect(list(entry())).toEqual(['27:31', '5.02km', '5:29/km', '152bpm'])
  expect(list(entry({ kind: 'yoga', heartRate: 0 }))).toEqual(['27:31'])
  expect(list({ id: '', date: '', logged_at: '', raw_text: '', exercise: { name: 'Workout', time: '40', distance: '5 km' } })).toEqual(['40min', '5 km'])
})

it('dayProgress fills with watch minutes, or at once with something typed', () => {
  const typed = { id: 'a', date: '', logged_at: '', raw_text: 'Squat' }
  expect(dayProgress([], 15)).toEqual({ done: 0 })
  expect(dayProgress([typed], 15)).toEqual({ done: 1 })
  expect(dayProgress([entry({ seconds: 6 * 60 })], 15)).toEqual({ done: 0.4, minutes: 6 })
  expect(dayProgress([entry({ seconds: 6 * 60 }), entry({ seconds: 9 * 60 })], 15)).toEqual({ done: 1, minutes: 15 })
  const row = { ...typed, exercise: { name: 'Row', time: '7:30' } }
  expect(dayProgress([row], 15)).toEqual({ done: 7 / 15, minutes: 7 })
  expect(dayProgress([{ ...typed, exercise: { name: 'Plank', time: 'a bit' } }], 15).done).toBe(1)
  // Probably the same workout, so not added up.
  expect(dayProgress([entry({ seconds: 6 * 60 }), row], 15).minutes).toBe(7)
  // The watch knows how long it was, so exercises do not finish the day.
  expect(dayProgress([entry({ seconds: 6 * 60 }), typed], 15)).toEqual({ done: 0.4, minutes: 6 })
  expect(dayProgress([entry({ seconds: 6 * 60 }), { ...typed, minimum: true }], 15)).toEqual({ done: 1, minutes: 6 })
  expect(dayProgress([typed, { ...typed, exercise: { name: 'Plank', time: '0:30' } }], 15)).toEqual({ done: 1 })
  const old = { ...typed, raw_text: 'Kettlebells 20 min' }
  expect(dayProgress([entry({ seconds: 6 * 60 }), old], 15)).toEqual({ done: 1, minutes: 20 })
  expect(dayProgress([{ ...typed, raw_text: 'Plank 0:30' }], 15)).toEqual({ done: 1 })
  // Thirds of a minute do not add up exactly.
  expect(dayProgress([2, 869, 29].map((seconds) => entry({ seconds })), 15)).toEqual({ done: 1, minutes: 15 })
  expect(dayProgress([entry({ seconds: 899 })], 15).done).toBeLessThan(1)
  const byHand = { ...typed, summary: true as const, exercise: { name: 'Workout', time: '40' } }
  expect(dayProgress([byHand, typed], 15)).toEqual({ done: 1, minutes: 40 })
})

it('keeps two short workouts apart, whichever source they come from', () => {
  const start = (seconds: number, more: Partial<WatchWorkout> = {}) => workoutEntry({ kind: 'strengthTraining', start: new Date(Date.UTC(2026, 11, 30, 10, 0, seconds)).toISOString(), seconds: 50, ...more }, counts, new Date())!
  const seen = new Set([start(0).id, start(60).id])
  expect(withKnownIds([start(5), start(62)], seen).map(({ id }) => id)).toEqual([...seen])
  // The second one is new, so it does not take the place of the first.
  expect(withKnownIds([start(0), start(60)], new Set([start(0).id])).map(({ id }) => id)).toEqual([...seen])
  expect(withKnownIds([start(300)], seen)[0]!.id).toBe(start(300).id)
})

it('does not take an exercise for 15 minutes', () => {
  const lift = { id: 'a', date: '2027-01-01', logged_at: '', raw_text: 'Split jerk 5×2', exercise: { name: 'Split jerk' } }
  expect(dayProgress([lift], 15)).toEqual({ done: 0 })
  expect(dayProgress([{ ...lift, id: 'p', program: true as const }], 15).done).toBe(0)
  expect(dayProgress([lift, { ...lift, id: 'm', minimum: true as const }], 15)).toEqual({ done: 1 })
  expect(dayProgress([lift, { ...lift, id: 'w', watch: { kind: 'running', seconds: 900 } }], 15)).toEqual({ done: 1, minutes: 15 })
  // A day from before stays as it was.
  expect(dayProgress([{ ...lift, date: '2026-12-31' }], 15).done).toBe(1)
})

it('logs every workout of a day, two of one kind included', () => {
  const at = (kind: string, hour: string) => workoutEntry({ kind, start: `2026-12-27T${hour}:00:00.000Z`, seconds: 1800 }, counts, now)!
  const found = [at('strengthTraining', '07'), at('strengthTraining', '12'), at('running', '18')]
  expect(newEntries(found, { entries: [], seenIds: new Set() } as never)).toHaveLength(3)
  expect(newEntries(found, { entries: [found[0]!], seenIds: new Set([found[0]!.id]) } as never)).toHaveLength(2)
})

it('keeps a day from before 2027 as it was once its old words are read', () => {
  const summary = { id: 's', date: '2026-12-20', logged_at: '', raw_text: 'Workout 20 min', summary: true as const, exercise: { name: 'Workout', time: '20' } }
  for (const text of ['Run 2 km 12:00', 'Yoga 10 min', 'Plank 1 min', 'Squat 3×5 100kg', 'Yoga 40 min']) {
    const old = { id: '1', date: '2026-12-20', logged_at: '', raw_text: text }
    const [now] = renamed([old])
    expect(now).toMatchObject({ original_text: text, fromWords: true })
    for (const others of [[], [summary]]) expect(dayProgress([now!, ...others], 15)).toEqual(dayProgress([old, ...others], 15))
  }
})

it('keeps an old day done when only the name of its words is put right', () => {
  const old = { id: '1', date: '2026-12-20', logged_at: '', raw_text: 'Row: 2 min warm up. 45 Cals' }
  const named = editEntry(old, { name: 'Rowing Machine', time: '2' })
  expect(named).toMatchObject({ original_text: old.raw_text, exercise: { name: 'Rowing Machine' } })
  expect(dayProgress([named], 15)).toEqual(dayProgress([old], 15))
  expect(dayProgress([editEntry(named, { name: 'Ski Erg', time: '2' })], 15).done).toBe(1)
  // A time the owner types is how long it was.
  expect(dayProgress([editEntry(named, { name: 'Rowing Machine', time: '20' })], 15)).toMatchObject({ minutes: 20 })
})

it('does not let a short run brought in later undo a day of old workouts', () => {
  const lift: LogEntry = { id: 'old-a', date: '2025-03-01', logged_at: '', raw_text: 'Squat 3×5 100kg', exercise: { name: 'Squat', sets: '3', reps: '5', weight: '100' } }
  const warmUp: LogEntry = { id: 'w', date: '2025-03-01', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 480 } }
  expect(dayProgress([lift, warmUp], 15).done).toBe(1)
})

it('is not undone by a short workout brought in long after', () => {
  const lift = { id: 'a', date: '2026-06-01', logged_at: '2026-06-01T10:00:00Z', raw_text: 'Squat 5×5', exercise: { name: 'Squat' } }
  const late = { id: 'watch-1', date: '2026-06-01', logged_at: '2027-01-02T10:00:00Z', raw_text: 'Strength', watch: { kind: 'strengthTraining', seconds: 600 } }
  expect(dayProgress([lift, late], 15)).toEqual({ done: 1, minutes: 10 })
})
