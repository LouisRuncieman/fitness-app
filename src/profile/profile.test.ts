import { describe, expect, it } from 'vitest'
import { decodeProfile, parseKg } from './profile'

describe('decodeProfile', () => {
  it('fills in missing fields and keeps unknown ones', () => {
    expect(decodeProfile('{"goals":"Row","later":[1]}')).toMatchObject({ goals: 'Row', squatKg: '', later: [1] })
  })

  it('refuses anything it would lose', () => {
    for (const bad of ['', '{"goals":"a', 'null', '[]', '"text"', '{"goals":5}']) expect(decodeProfile(bad)).toBeUndefined()
  })
})

describe('parseKg', () => {
  it('accepts a point or a comma', () => {
    expect(['100', '42.5', ' 42,5 ', '42,'].map(parseKg)).toEqual([100, 42.5, 42.5, 42])
  })

  it('refuses anything else', () => {
    for (const bad of ['', '0', '-5', '1,000.5', '40kg', '.']) expect(parseKg(bad)).toBeUndefined()
  })
})
