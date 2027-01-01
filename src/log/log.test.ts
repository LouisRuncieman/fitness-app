import { encodeBody, encodeNights, encodeOrder, encodeSkipped } from './log'
import { describe, expect, it } from 'vitest'
import type { ProgramDay } from '../program/program'
import { createEntry, decodeLog, editEntry, encodeDeletion, encodeEntries, encodePlans, plansToKeep } from './log'

const now = new Date('2026-12-30T18:00:00Z')

const entry = (id: string, name: string) => createEntry(id, '2026-12-30', now, { name })

describe('entries', () => {
  it('keep the fields and a readable line', () => {
    expect(createEntry('a', '2026-12-30', now, { name: ' Squat ', sets: '3', reps: '5', weight: '95', rpe: '7', notes: ' ', time: '' })).toEqual({
      id: 'a',
      date: '2026-12-30',
      logged_at: '2026-12-30T18:00:00.000Z',
      raw_text: 'Squat 3×5 95kg · RPE 7',
      exercise: { name: 'Squat', sets: '3', reps: '5', weight: '95', rpe: '7' },
    })
  })

  it('can be edited in place, but the watch keeps its own summary', () => {
    const edited = editEntry(entry('a', 'Squat'), { name: 'Squat', weight: '100' })
    expect(decodeLog(encodeEntries([entry('a', 'Squat'), entry('b', 'Run')]) + encodeEntries([edited])).entries).toEqual([edited, entry('b', 'Run')])
    const old = { id: 'o', date: '', logged_at: '', raw_text: 'Squat 3x5 @ 90kg' }
    expect(editEntry(old, { name: 'Squat', sets: '3', reps: '5', weight: '90' })).toBe(old)
    const changed = editEntry(old, { name: 'Squat', weight: '95' })
    expect(editEntry(changed, { name: 'Squat', weight: '96' })).toMatchObject({ raw_text: 'Squat 96kg', original_text: 'Squat 3x5 @ 90kg' })
    const run = { ...entry('w', ''), raw_text: 'Run · 20:00', watch: { kind: 'running', seconds: 1200 } }
    expect(editEntry(run, { name: '', rpe: '6' })).toMatchObject({ raw_text: 'Run · 20:00', exercise: { rpe: '6' } })
  })
})

describe('the log file', () => {
  const entries = [entry('id1', 'Run'), entry('id2', 'Push-ups')]

  it('reads back what was written, in order', () => {
    expect(decodeLog(encodeEntries(entries))).toMatchObject({ entries, unreadable: 0 })
    expect(decodeLog('')).toMatchObject({ entries: [], unreadable: 0 })
  })

  it('leaves out deleted entries', () => {
    expect(decodeLog(encodeEntries(entries) + encodeDeletion('id1')).entries).toEqual([entries[1]])
  })

  it('survives a line cut short, and counts it', () => {
    const cut = encodeEntries([entries[0]!]).slice(0, -10)
    expect(decodeLog(cut + encodeEntries([entries[1]!]))).toMatchObject({ entries: [entries[1]], unreadable: 1 })
    expect(decodeLog('\nnull\n5\n{"id":1}').unreadable).toBe(3)
  })
})

describe('the plan of each day', () => {
  const day = (date: string, session = 'Squat'): ProgramDay => ({ date, session, goal: 'g', minimum: 'm', type: 'yoga', exercises: [] })

  it('is kept once the day has passed, or something is logged today', () => {
    const program = [day('2026-12-29'), day('2026-12-30'), day('2026-12-31')]
    const dates = (text: string, today = '2026-12-30') => plansToKeep(program, decodeLog(text), today).map(([date]) => date)
    expect(dates('')).toEqual(['2026-12-29'])
    const logged = encodeEntries([entry('a', 'Run')])
    expect(dates(logged)).toEqual(['2026-12-29', '2026-12-30'])
    expect(dates(logged + encodePlans([['2026-12-29', { day: day('2026-12-29') }]]))).toEqual(['2026-12-30'])
  })

  it('reads back with its edit, and the last one counts', () => {
    const first = encodePlans([['2026-12-29', { day: day('2026-12-29') }]])
    const edited = { day: day('2026-12-29'), edited: day('2026-12-29', 'Run') }
    const { plans, unreadable, entries } = decodeLog(first + encodePlans([['2026-12-29', edited]]))
    expect([plans.get('2026-12-29'), unreadable, entries]).toEqual([edited, 0, []])
    expect(decodeLog(encodePlans([['2026-12-28', { day: null }]])).plans.get('2026-12-28')).toEqual({ day: null })
  })

  it('counts a damaged one as unreadable', () => {
    expect(decodeLog('\n{"plan":"2026-12-29","day":{"date":"2026-12-29"}}')).toMatchObject({ unreadable: 1, plans: new Map() })
    expect(decodeLog(encodePlans([['2026-12-29', { day: day('2026-12-30') }]])).unreadable).toBe(1)
  })
})

it('puts a day in the order it was given, and leaves later entries at the end', () => {
  const add = (id: string, date = '2026-12-30') => encodeEntries([{ id, date, logged_at: '', raw_text: id }])
  const order = encodeOrder('2026-12-30', ['c', 'gone', 'a', 'b'])
  const read = (text: string) => decodeLog(text).entries.map(({ id }) => id).join('')
  expect(read(add('a') + add('x', '2026-12-31') + add('b') + add('c') + order + add('d'))).toBe('cxabd')
  // An edit keeps its place, and the last order counts.
  expect(read(add('a') + add('b') + encodeOrder('2026-12-30', ['b', 'a']) + add('a'))).toBe('ba')
  expect(decodeLog('{"order":"2026-12-30","ids":[1]}').unreadable).toBe(1)
})

it('keeps the latest reading of each night', () => {
  const night = { asleep: 380, from: '2026-12-29T23:00:00.000Z', to: '2026-12-30T06:00:00.000Z' }
  const text = encodeNights([['2026-12-30', night]]) + encodeNights([['2026-12-30', { ...night, pulse: 51.5 }]])
  expect(decodeLog(text)).toMatchObject({ unreadable: 0, entries: [] })
  expect([...decodeLog(text).nights]).toEqual([['2026-12-30', { ...night, pulse: 51.5 }]])
  expect(decodeLog('{"night":"2026-12-30"}').unreadable).toBe(1)
})

it('adds up what Garmin says about a day', () => {
  const { body, unreadable } = decodeLog(encodeBody([['2026-12-30', { battery: 80, stress: 30 }]]) + encodeBody([['2026-12-30', { battery: 85 }]]))
  expect([[...body], unreadable]).toEqual([[['2026-12-30', { battery: 85, stress: 30 }]], 0])
})

it('leaves out an exercise of the wrong shape, and says so', () => {
  const line = (exercise: unknown) => JSON.stringify({ id: 'a', date: '2026-12-30', logged_at: '', raw_text: 'x', exercise })
  // The last one is a note on a workout of the watch.
  for (const exercise of [undefined, { name: 'Squat', reps: '5' }, { name: '', rpe: '7' }]) expect(decodeLog(line(exercise))).toMatchObject({ entries: [{ id: 'a' }], unreadable: 0 })
  for (const exercise of [null, 'Squat', {}, { name: 5 }, { name: 'Squat', reps: 5 }]) expect(decodeLog(line(exercise))).toMatchObject({ entries: [], unreadable: 1 })
})

it('leaves out a workout with numbers it cannot draw, and counts it', () => {
  const line = (watch: unknown) => `\n${JSON.stringify({ id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch })}`
  expect(decodeLog(line({ kind: 'running', seconds: 60, curve: { every: 15, bpm: [100, null] } })).entries).toHaveLength(1)
  for (const watch of [null, { kind: 'running' }, { kind: 'running', seconds: 60, curve: { every: 15 } }]) expect(decodeLog(line(watch))).toMatchObject({ entries: [], unreadable: 1 })
})

it('keeps what was crossed off, without it being an entry', () => {
  const skip = (texts: string[]) => encodeSkipped('2026-12-30', texts)
  const { entries, skipped, unreadable } = decodeLog(skip(['Row 45 cal']) + skip(['Row 45 cal', 'Squat 3×5']))
  expect([entries, [...skipped], unreadable]).toEqual([[], [['2026-12-30', ['Row 45 cal', 'Squat 3×5']]], 0])
  expect(decodeLog(skip(['Row']) + skip([])).skipped.get('2026-12-30')).toEqual([])
  expect(decodeLog('{"skipped":"2026-12-30","exercises":[1]}').unreadable).toBe(1)
})

it('keeps no RPE on a move of a circuit', () => {
  const move = (id: string, name: string, circuit = 'c') => ({ ...entry(id, name), exercise: { name, reps: '10', rpe: '7' }, circuit })
  const lone = move('c', 'Squat', 'left')
  const [row, burpees, squat] = decodeLog(encodeEntries([move('a', 'Row'), move('b', 'Burpee'), lone])).entries
  expect([row!.exercise, burpees!.exercise]).toEqual([{ name: 'Row', reps: '10' }, { name: 'Burpee', reps: '10' }])
  // A move left on its own is an exercise like any other, even round by round.
  expect(squat!.exercise!.rpe).toBe('7')
  const rounds = decodeLog(encodeEntries([move('d', 'Squat', 'r'), move('e', 'Squat', 'r')])).entries
  expect(rounds.map(({ exercise }) => exercise!.rpe)).toEqual(['7', '7'])
})
