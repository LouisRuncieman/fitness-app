import { expect, it, vi } from 'vitest'
import type { LogEntry } from '../log/log'
import { heartLoad, heartWorkouts, intensityMinutes, zoneTotals } from './heart'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const entry = (date: string, bpm?: (number | null)[]): LogEntry => ({
  id: date,
  date,
  logged_at: '',
  raw_text: '',
  watch: { kind: 'running', seconds: 60, ...(bpm && { maxHeartRate: 190, curve: { every: 60, bpm } }) },
})

it('adds up zones, load and intensity minutes', () => {
  const workouts = heartWorkouts([entry('2026-12-31', [190, null]), entry('2026-12-30'), entry('2026-12-29', [100, 128, 130, 154])])
  expect(workouts.map(({ date }) => date)).toEqual(['2026-12-29', '2026-12-31'])
  expect(zoneTotals(workouts, 200)).toEqual([60, 120, 60, 0, 60])
  expect(heartLoad(workouts, 200)).toBe(1 + 2 * 2 + 3 + 5)
  // 100 is too easy, 128 and 130 are brisk, 154 and 190 are hard.
  expect(intensityMinutes(workouts, 200)).toBe(1 + 1 + 2 + 2)
  expect([zoneTotals([], 200), heartLoad([], 200), intensityMinutes([], 200)]).toEqual([[0, 0, 0, 0, 0], 0, 0])
})
