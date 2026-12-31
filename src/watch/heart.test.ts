import { expect, it, vi } from 'vitest'
import { curveFrom, isComplete, maxHeartRate, zoneSeconds, zoneStarts } from './heart'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const beats = (...list: [second: number, bpm: number][]) => list.map(([second, bpm]) => ({ time: second * 1000, bpm }))

it('averages many readings, and fills in between few', () => {
  const second = Array.from({ length: 60 }, (_, index): [number, number] => [index, index < 15 ? 100 : 160])
  expect(curveFrom(beats(...second), 0, 60_000)).toEqual({ maxHeartRate: 160, curve: { every: 15, bpm: [100, 160, 160, 160] } })
  expect(curveFrom(beats([0, 100], [60, 160]), 0, 60_000)!.curve.bpm).toEqual([100, 123, 138, 160])
})

it('says nothing where there were no readings, or impossible ones', () => {
  const curve = curveFrom(beats([5, 100], [300, 150], [310, 0], [900, 190]), 0, 600_000)!
  expect(curve.maxHeartRate).toBe(150)
  expect(curve.curve.bpm).toHaveLength(40)
  expect([curve.curve.bpm[0], curve.curve.bpm[5], curve.curve.bpm[20], curve.curve.bpm[39]]).toEqual([100, null, 150, null])
  expect(isComplete(curve.curve)).toBe(false)
  expect(curveFrom([], 0, 60_000)).toBeUndefined()
})

it('keeps long workouts short', () => {
  const { every, bpm } = curveFrom(beats([0, 100], [100, 100]), 0, 2 * 3_600_000)!.curve
  expect([every, bpm.length]).toEqual([60, 120])
})

it('puts time into zones by the maximum from the profile, or the highest seen', () => {
  const entry = { id: '', date: '', logged_at: '', raw_text: '', watch: { kind: 'running', seconds: 60, maxHeartRate: 180 } }
  expect([maxHeartRate(' 190 ', [entry]), maxHeartRate('19', [entry]), maxHeartRate('', [])]).toEqual([{ bpm: 190, isTyped: true }, { bpm: 180, isTyped: false }, undefined])
  expect(zoneStarts(200)).toEqual([120, 140, 160, 180])
  expect(zoneSeconds({ every: 15, bpm: [90, 119, 120, null, 160, 200] }, 200)).toEqual([30, 15, 0, 15, 15])
})
