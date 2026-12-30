import { afterEach, describe, expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import { lineFor } from './lines'
import { findLeftovers, planNotifications } from './plan'

const daily = { time: '07:30', mode: 'program' as const, restDays: true, lines: false, days: [0, 1, 2, 3, 4, 5, 6] }

describe('planNotifications', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('plans every day of the coming weeks at 07:30 with unique day ids', () => {
    const planned = planNotifications(program, daily, new Date(2026, 11, 30, 14, 0))
    expect(planned).toHaveLength(27)
    expect(planned[0]).toEqual({
      id: 20261231,
      title: 'S2OH technique + upper · solid day',
      body:
        'Minimum: 15 min technique and light S2OH sets.\n' +
        'Goal: 5 min split jerk drills, S2OH 5×3 at RPE 6–7, DB bench 2×8 easy.',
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

  it('adds a line that suits the day', () => {
    const withGap = program.filter(({ date }) => date !== '2027-01-21')
    const bodies = planNotifications(withGap, { ...daily, lines: true }, new Date(2027, 0, 20, 8, 0)).map(({ body }) => body)
    expect(bodies[0]).toBe(`At least 15 minutes, and make it hard.\n\n${lineFor('2027-01-21', 'rest')}`)
    expect(bodies[1]).toMatch(/^Minimum: .+\nGoal: /)
    expect(bodies[1]).toContain(lineFor('2027-01-22', 'any'))
    expect(bodies[2]).toContain(lineFor('2027-01-23', 'big'))
    expect(bodies[3]).toContain(lineFor('2027-01-24', 'any'))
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
