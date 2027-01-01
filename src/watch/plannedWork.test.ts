import { expect, it } from 'vitest'
import type { LogEntry } from '../log/log'
import type { ProgramDay } from '../program/program'
import { doneByWatch } from './plannedWork'

const plan = (type: ProgramDay['type'], goal: string, date = '2027-01-13'): ProgramDay => ({ date, session: 'Run', goal, minimum: '', type, effort: 1, exercises: [] })
const watch = (kind: string, seconds: number, metres?: number): LogEntry => ({ id: `${kind}${seconds}`, date: '2027-01-13', logged_at: '', raw_text: '', watch: { kind, seconds, ...(metres && { metres }) } })

it('counts a run that reaches the planned distance or time', () => {
  const three = plan('running', '3km at controlled, even effort.')
  expect([doneByWatch(three, [watch('running', 900, 2960)]), doneByWatch(three, [watch('running', 1800, 2500)])]).toEqual([true, false])
  const jog = plan('running', '15–20 min relaxed conversational jog.')
  expect([doneByWatch(jog, [watch('running', 890)]), doneByWatch(jog, [watch('running', 600)])]).toEqual([true, false])
  const intervals = plan('running', '5 min warm-up, 5×2 min brisk with 1 min easy jog between.')
  expect([doneByWatch(intervals, [watch('running', 960)]), doneByWatch(intervals, [watch('running', 700)])]).toEqual([true, false])
})

it('adds up every part of a goal, without its pace and rests', () => {
  const isDone = (goal: string, seconds: number, metres: number) => doneByWatch(plan('running', goal), [watch('running', seconds, metres)])
  expect([isDone('1 km warm-up, then 5 km steady.', 600, 1200), isDone('1 km warm-up, then 5 km steady.', 2400, 6000)]).toEqual([false, true])
  expect([isDone('6×400 m hard with 2 min rest.', 900, 1500), isDone('6×400 m hard with 2 min rest.', 900, 2400)]).toEqual([false, true])
  expect([isDone('30 min easy, then 4×100 m strides.', 180, 500), isDone('30 min easy, then 4×100 m strides.', 1900, 5000)]).toEqual([false, true])
  expect([isDone('45 minutes easy.', 2700, 8000), isDone('1 hour easy.', 1800, 5000), isDone('5 to 6 km.', 1800, 5000), isDone('3km in 20 min.', 1000, 3000)]).toEqual([true, false, true, true])
  expect([isDone('30 min at 6 min/km.', 1800, 5000), isDone('5–6 km easy.', 1800, 5050), isDone('5–6 km easy.', 1800, 4500)]).toEqual([true, true, false])
})

it('counts yoga that lasts as long as planned, and at least the minimum', () => {
  const yoga = plan('yoga', '20–30 min focused yoga.')
  expect([180, 900, 1200].map((seconds) => doneByWatch(yoga, [watch('yoga', seconds)]))).toEqual([false, false, true])
  expect(doneByWatch(yoga, [watch('yoga', 600), watch('yoga', 601)])).toBe(true)
  expect([180, 900].map((seconds) => doneByWatch(plan('yoga', 'Yoga.'), [watch('yoga', seconds)]))).toEqual([false, true])
  expect(doneByWatch(yoga, [watch('running', 3600, 9000)])).toBe(false)
  expect(doneByWatch(plan('yoga', 'Yoga.', '2026-12-27'), [watch('yoga', 1800)])).toBe(false)
})

it('reads the time of yoga however it is written, and never guesses', () => {
  const after = (goal: string, seconds: number) => doneByWatch(plan('yoga', goal), [watch('yoga', seconds)])
  for (const goal of ['20-minute yoga', '20’ yoga', '20min flow']) expect([after(goal, 900), after(goal, 1200)]).toEqual([false, true])
  expect([after('1hr yoga', 3000), after('Yoga, lesson 12', 3600), after('Focused yoga', 870)]).toEqual([false, false, false])
})

it('reads marks for minutes and seconds, and takes no heart rate or target for time', () => {
  // The fewest minutes that do, for a run that is far enough.
  const needs = (goal: string, metres = 50_000) => [...Array(200).keys()].find((minutes) => doneByWatch(plan('running', goal), [watch('running', minutes * 60 + 1, metres)]))
  expect(['30 min easy run, zone 2 HR.', '30 min easy at 130–140 HR', '5 km in zone 2 HR', 'HR 140, 1 hr easy'].map((goal) => needs(goal))).toEqual([30, 30, 0, 60])
  expect(['3 km in under 15’', '15 min jog, then 3×20’’ strides', "15 min jog, then 3×20'' strides", '6×400 m at 90’’, 2’ rest'].map((goal) => needs(goal))).toEqual([0, 15, 15, 0])
  expect(['20’–30’ easy jog', '20 min–30 min jog', '5×2’ with 1’ rest', '30’ at 5’30/km', '30 min at 5’30”/km', '30’ at 5’–6’/km'].map((goal) => needs(goal))).toEqual([20, 20, 10, 30, 30, 30])
  expect(['30’ at 5’00”–5’30”/km', "30 min at 5'30\" pace", '20’ pace run'].map((goal) => needs(goal))).toEqual([30, 30, 20])
  expect([needs('10,5 km easy', 5000), needs('10,5 km easy', 10_500)]).toEqual([undefined, 0])
  expect([needs('1,500 m easy', 500), needs('1,500 m easy', 1500)]).toEqual([undefined, 0])
})
