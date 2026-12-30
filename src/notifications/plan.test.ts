import { afterEach, describe, expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import { findLeftovers, planNotifications } from './plan'

describe('planNotifications', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('plans every remaining day at 07:30 with unique day ids', () => {
    const planned = planNotifications(program, '07:30', new Date(2026, 11, 30, 14, 0))
    expect(planned).toHaveLength(24)
    expect(planned[0]).toEqual({
      id: 20261231,
      title: 'S2OH technique + upper · solid day',
      body:
        'Minimum: 15 min technique and light S2OH sets.\n' +
        'Goal: 5 min split jerk drills, S2OH 5×3 at RPE 6–7, DB bench 2×8 easy.',
      at: new Date(2026, 11, 31, 7, 30),
    })
    expect(new Set(planned.map(({ id }) => id)).size).toBe(24)
  })

  it('includes today only before the notification time', () => {
    const first = (now: Date) => planNotifications(program, '07:30', now)[0]?.id
    expect(first(new Date(2027, 0, 5, 7, 29, 59))).toBe(20270105)
    expect(first(new Date(2027, 0, 5, 7, 30))).toBe(20270106)
  })

  it('plans nothing once the program is over', () => {
    expect(planNotifications(program, '07:30', new Date(2027, 0, 23, 8, 0))).toEqual([])
  })

  it('uses local time in every time zone', () => {
    for (const zone of ['Pacific/Auckland', 'America/Los_Angeles', 'Europe/London']) {
      vi.stubEnv('TZ', zone)
      const [next] = planNotifications(program, '07:30', new Date(2027, 0, 4, 12, 0))
      expect([next?.at.getDate(), next?.at.getHours(), next?.at.getMinutes()]).toEqual([5, 7, 30])
    }
  })

  it('rejects an invalid time', () => {
    expect(() => planNotifications(program, '7.30', new Date())).toThrow('7.30')
  })
})

describe('findLeftovers', () => {
  const leftovers = (pending: number[], now: Date) =>
    findLeftovers(pending, planNotifications(program, '07:30', now), program, now)

  it('clears past and removed days but not future days, today or ids that are not program days', () => {
    const now = new Date(2027, 0, 5, 7, 35)
    expect(leftovers([20270104, 20270105, 20270106, 20270301, 1_000_000], now)).toEqual([20270104, 20270301])
  })
})
