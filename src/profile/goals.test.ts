import { expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import type { LogEntry } from '../log/log'
import { check, competitionsAhead, competitionsOver, daysUntil, goalsByYear, suggested, withGoal, type Goal } from './goals'
import { decodeProfile } from './profile'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const TODAY = '2026-12-31'
const goal = (id: string, more: Partial<Goal> = {}): Goal => ({ id, title: id, ...more })
const ids = (goals: Goal[]) => goals.map(({ id }) => id)
const entry = (raw_text: string, date = TODAY): LogEntry => ({ id: raw_text, date, logged_at: '', raw_text })
const read = (goals: Goal[], entries: LogEntry[] = []) => check(goals, { entries, schedule: [], today: TODAY })

it('keeps competitions apart, soonest first, until their day has passed', () => {
  const list = [goal('later', { date: '2027-05-01' }), goal('undated'), goal('today', { date: TODAY }), goal('gone', { date: '2026-12-01' }), goal('done', { isDone: true })].map((item) => ({ ...item, isCompetition: true as const }))
  const all = [...list, goal('Deadlift 200 kg')]
  expect(ids(competitionsAhead(all, TODAY))).toEqual(['today', 'later', 'undated'])
  expect(ids(competitionsOver(all, TODAY))).toEqual(['done', 'gone'])
  expect(ids(read(all).map((item) => item.goal))).toEqual(['Deadlift 200 kg'])
})

it('sorts goals by how far ahead they are, and keeps one whose day has passed', () => {
  const list = [goal('any'), goal('long', { term: 'long' }), goal('short, late', { term: 'short', date: '2027-03-01' }), goal('short, passed', { term: 'short', date: '2026-12-01' }), goal('medium', { term: 'medium' })]
  expect(read(list).map((item) => [item.goal.id, item.isReached])).toEqual([['short, passed', false], ['short, late', false], ['medium', false], ['long', false], ['any', false]])
})

it('ticks off what the log shows, and takes it back if the log is corrected', () => {
  const lift = goal('Deadlift 200 kg', { since: '2026-12-30', target: { kind: 'lift', name: 'Deadlift', kg: 200 } })
  const done = [entry('Deadlift 1×1 200kg')]
  expect(read([lift], done)[0]).toMatchObject({ isReached: true, progress: { reachedOn: TODAY } })
  expect(read([lift], [entry('Deadlift 1×1 20kg')])[0]!.isReached).toBe(false)
  // Before the goal was set.
  expect(read([lift], [entry('Deadlift 1×1 200kg', '2026-12-29')])[0]!.isReached).toBe(false)
  // One in words, or of a kind from a newer version, is up to the user.
  for (const target of [undefined, { kind: 'swim' }]) expect(read([{ ...lift, target } as Goal], done)[0]).toMatchObject({ progress: {}, isReached: false })
  expect(read([goal('Touch my toes', { isDone: true })])[0]!.isReached).toBe(true)
})

it('looks back by the year each was set in, with when it was reached', () => {
  const lift = goal('Deadlift 200 kg', { since: '2025-06-01', target: { kind: 'lift', name: 'Deadlift', kg: 200 } })
  const list = [goal('old'), lift, goal('toes', { since: '2026-02-01', isDone: true, doneOn: '2026-03-01' }), goal('new', { since: '2026-05-01' })]
  expect(goalsByYear(read(list, [entry('Deadlift 1×1 200kg')])).map(({ year, list }) => [year, list.map((item) => [item.goal.id, item.reachedOn])])).toEqual([
    ['2026', [['new', undefined], ['toes', '2026-03-01']]],
    ['2025', [['Deadlift 200 kg', TODAY]]],
    [undefined, [['old', undefined]]],
  ])
})

it('adds one, or replaces it', () => {
  const list = [goal('a'), goal('b')]
  expect(withGoal(list, goal('b', { notes: 'x' }))).toEqual([goal('a'), goal('b', { notes: 'x' })])
  expect(ids(withGoal(list, goal('c')))).toEqual(['a', 'b', 'c'])
})

it('counts days over the change to summer time', () => {
  expect([daysUntil('2027-01-01', TODAY), daysUntil('2027-04-01', TODAY)]).toEqual([1, 91])
})

it('suggests a competition of the program until it is a goal', () => {
  expect(suggested([], program, TODAY).map(({ session }) => session)).toEqual(['ATHX competition'])
  expect(suggested([goal('mine', { date: '2027-01-23' })], program, TODAY)).toEqual([])
  expect(suggested([], program, '2027-01-24')).toEqual([])
})

it('is kept in the profile, which counts as damaged if a goal cannot be read', () => {
  // As version 0.0.85 wrote it, with a field that is no longer used.
  const old = [{ id: 'a', title: 'ATHX', isCompetition: true, isMain: true, date: '2027-01-23' }]
  expect(decodeProfile(JSON.stringify({ targets: old }))?.targets).toEqual(old)
  expect(decodeProfile('{"goals":"Row"}')?.targets).toBeUndefined()
  for (const targets of ['x', [{ id: 'a' }], [null]]) expect(decodeProfile(JSON.stringify({ targets }))).toBeUndefined()
})
