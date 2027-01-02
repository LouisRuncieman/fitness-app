import { describe, expect, it } from 'vitest'
import { parseProgram } from './program'
import { shorten, shortName } from './short'

describe('shortName', () => {
  it('is the program’s own, or else the start of the session’s name where that fits', () => {
    const [named, plain] = parseProgram('Date,Session,Short name,Goal session,15-minute minimum,Type\n2027-03-01,Strength maintenance,Heavy legs,Go,Go,weight training\n2027-03-02,Easy run,,Go,Go,running')
    expect([shortName(named!), shortName(plain!)]).toEqual(['Heavy legs', 'Easy run'])
    expect([shorten('Upper + core', 'powerlifting'), shorten('Competition rehearsal', 'conditioning'), shorten('', 'yoga')]).toEqual(['Upper', 'Mixed', 'Yoga'])
  })

  it('does not use one that a square would cut off', () => {
    const day = { date: '2027-03-01', session: 'Tempo', type: 'running' as const, goal: '', minimum: '', exercises: [] }
    expect([shortName({ ...day, shortName: 'Intervals' }), shortName({ ...day, shortName: 'Long easy run' })]).toEqual(['Run', 'Long easy'])
  })

  it('names the days of the built-in program, also in a copy from before it did', () => {
    expect(shortName({ date: '2027-01-14', session: 'S2OH strength', type: 'powerlifting', goal: '', minimum: '', exercises: [] })).toBe('Heavy press')
  })
})
