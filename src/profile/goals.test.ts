import { expect, it } from 'vitest'
import { program } from '../program/bundled'
import { daysUntil, goalsAhead, past, suggested, upcoming, withGoal, type Goal } from './goals'
import { decodeProfile } from './profile'

const TODAY = '2026-12-31'
const goal = (id: string, more: Partial<Goal> = {}): Goal => ({ id, title: id, ...more })
const ids = (goals: Goal[]) => goals.map(({ id }) => id)
const LIST = [goal('later', { date: '2027-05-01' }), goal('undated'), goal('today', { date: TODAY }), goal('gone', { date: '2026-12-01' }), goal('reached', { isDone: true }), goal('main', { isMain: true })]

it('sorts what is ahead and what is over', () => {
  expect(ids(upcoming(LIST, TODAY))).toEqual(['today', 'later', 'undated', 'main'])
  expect(ids(past(LIST, TODAY))).toEqual(['gone', 'reached'])
  expect(ids(goalsAhead(LIST, TODAY))).toEqual(['today', 'main'])
  expect(goalsAhead([goal('undated')], TODAY)).toEqual([])
  expect(ids(goalsAhead([goal('both', { isMain: true, date: '2027-01-01' })], TODAY))).toEqual(['both'])
})

it('has one main goal at most', () => {
  expect(withGoal(LIST, goal('undated', { isMain: true })).filter(({ isMain }) => isMain)).toEqual([goal('undated', { isMain: true })])
  expect(withGoal(LIST, goal('new', { isMain: true })).filter(({ isMain }) => isMain)).toHaveLength(1)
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
  expect(decodeProfile(JSON.stringify({ targets: LIST }))?.targets).toEqual(LIST)
  expect(decodeProfile('{"goals":"Row"}')?.targets).toBeUndefined()
  for (const targets of ['x', [{ id: 'a' }], [null]]) expect(decodeProfile(JSON.stringify({ targets }))).toBeUndefined()
})
