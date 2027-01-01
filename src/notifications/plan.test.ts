import { afterEach, describe, expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import type { LineKind } from './lines'
import lines from './lines.json'
import { findLeftovers, planNotifications, planReminders } from './plan'

const daily = { time: '07:30', mode: 'program' as const, restDays: true, lines: false, days: [0, 1, 2, 3, 4, 5, 6] }

describe('planNotifications', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('plans every day of the coming weeks at 07:30 with unique day ids', () => {
    const planned = planNotifications(program, daily, new Date(2026, 11, 30, 14, 0))
    expect(planned).toHaveLength(27)
    expect(planned[0]).toEqual({
      id: 20261231,
      title: 'Upper + core · easy day',
      body: '15–20 min upper body and core circuit.',
      at: new Date(2026, 11, 31, 7, 30),
    })
    expect(new Set(planned.map(({ id }) => id)).size).toBe(27)
  })

  it('includes today only before the notification time', () => {
    const first = (now: Date) => planNotifications(program, daily, now)[0]?.id
    expect(first(new Date(2027, 0, 5, 7, 29, 59))).toBe(20270105)
    expect(first(new Date(2027, 0, 5, 7, 30))).toBe(20270106)
  })

  it('goes on after the program', () => {
    const planned = planNotifications(program, daily, new Date(2027, 0, 23, 8, 0))
    expect(planned).toHaveLength(27)
    expect(planned[0]).toMatchObject({ id: 20270124, title: 'Time to train', body: 'At least 15 minutes, and make it hard.' })
  })

  it('keeps to the chosen days and time', () => {
    const planned = planNotifications(program, { ...daily, time: '18:05', mode: 'days', days: [1, 4] }, new Date(2027, 0, 4, 12, 0))
    expect(planned.slice(0, 3).map(({ id }) => id)).toEqual([20270104, 20270107, 20270111])
    expect(planned[0]!.at).toEqual(new Date(2027, 0, 4, 18, 5))
  })

  it('can keep to the prescribed days, and calls a gap a rest day', () => {
    const withGap = program.filter(({ date }) => date !== '2027-01-21')
    const now = new Date(2027, 0, 20, 8, 0)
    const titles = (restDays: boolean) => planNotifications(withGap, { ...daily, restDays }, now).map(({ title }) => title)
    expect(titles(false)).toEqual(['Upper + core · easy day', 'ATHX competition · big day'])
    expect(titles(true).slice(0, 4)).toEqual(['Rest day', 'Upper + core · easy day', 'ATHX competition · big day', 'Time to train'])
  })

  it('is never empty when a session has no goal', () => {
    const [next] = planNotifications([{ ...program[0]!, date: '2027-01-05', goal: ' ', minimum: '15 min hard' }], daily, new Date(2027, 0, 5, 6, 0))
    expect(next!.body).toBe('15 min hard')
  })

  it('is only a line that suits the day, if lines are on', () => {
    const withGap = program.filter(({ date }) => date !== '2027-01-21')
    const bodies = planNotifications(withGap, { ...daily, lines: true }, new Date(2027, 0, 20, 8, 0)).map(({ body }) => body)
    const suits = (body: string | undefined, kind: LineKind) => lines[kind].some(({ text }) => body!.includes(text))
    expect(bodies.join('')).not.toMatch(/\n|15 min/)
    expect(suits(bodies[0], 'rest')).toBe(true)
    expect(suits(bodies[2], 'big')).toBe(true)
    expect(suits(bodies[2], 'any')).toBe(false)
  })

  it('gives big days different lines in turn, and never changes a line later', () => {
    const plan = (now: Date) => planNotifications(program, { ...daily, lines: true }, now)
    const first = plan(new Date(2026, 11, 29, 6, 0))
    const bigDays = first.filter(({ id }) => program.some(({ date, effort }) => effort === 3 && Number(date.replace(/-/g, '')) === id))
    const quotes = bigDays.map(({ body }) => body)
    expect(new Set(quotes.slice(0, lines.big.length)).size).toBe(Math.min(quotes.length, lines.big.length))
    const later = plan(new Date(2027, 0, 9, 6, 0))
    expect(later[0]).toEqual(first.find(({ id }) => id === later[0]!.id))
  })

  it('uses local time in every time zone', () => {
    for (const zone of ['Pacific/Auckland', 'America/Los_Angeles', 'Europe/London']) {
      vi.stubEnv('TZ', zone)
      const [next] = planNotifications(program, daily, new Date(2027, 0, 4, 12, 0))
      expect([next?.at.getDate(), next?.at.getHours(), next?.at.getMinutes()]).toEqual([5, 7, 30])
    }
  })

  it('rejects an invalid time', () => {
    expect(() => planNotifications(program, { ...daily, time: '7.30' }, new Date())).toThrow('7.30')
  })
})

it('findLeftovers clears past and dropped days, but keeps today unless told otherwise', () => {
  const now = new Date(2027, 0, 5, 7, 35)
  const leftovers = (keepToday: boolean) =>
    findLeftovers([20270104, 20270105, 20270106, 20270301, 1_000_000], planNotifications(program, daily, now), now, keepToday)
  expect(leftovers(true)).toEqual([20270104, 20270301])
  expect(leftovers(false)).toEqual([20270104, 20270105, 20270301])
})

it('asks for the next program as this one ends, and cancels that when there is another', () => {
  const planned = planReminders('2027-01-23', daily, new Date(2027, 0, 16, 12, 0))
  expect(planned.map(({ id, at }) => [id, at.getDate()])).toEqual([[120270122, 22], [120270124, 24]])
  expect(planned[0]).toMatchObject({ title: 'Your program ends tomorrow', extra: { view: 'program' } })
  expect(findLeftovers([1, 120270122, 120270124], [], new Date(2027, 0, 20), false)).toEqual([120270122, 120270124])
})

it('does not call a long gap before a new program rest days', () => {
  const later = [...program, { ...program[0]!, date: '2027-02-15' }]
  expect(planNotifications(later, daily, new Date(2027, 0, 30, 5, 0))[0]!.title).toBe('Time to train')
})
