import { expect, it } from 'vitest'
import { cuesBetween, DEFAULTS, formatClock, momentAt, phasesOf, type ClockSettings } from './clock'

const phases = (change: Partial<ClockSettings>) => phasesOf({ ...DEFAULTS, leadIn: false, ...change })

it('writes times as a gym clock does', () => {
  expect([0, 9.9, 60, 750, 3723].map(formatClock)).toEqual(['0:00', '0:09', '1:00', '12:30', '1:02:03'])
})

it('counts up without an end, or to the time cap', () => {
  expect(momentAt(phases({}), 5_000_000)).toMatchObject({ passed: 5000, done: false })
  const capped = phases({ cap: 60 })
  expect(momentAt(capped, 59_999).done).toBe(false)
  expect(momentAt(capped, 60_000)).toMatchObject({ passed: 60, left: 0, done: true })
})

it('counts down before the start', () => {
  const amrap = phases({ mode: 'amrap', leadIn: true })
  expect(momentAt(amrap, 0)).toMatchObject({ phase: { kind: 'ready' }, left: 3 })
  expect(momentAt(amrap, 3000)).toMatchObject({ phase: { kind: 'work' }, left: 900 })
})

it('goes through the rounds', () => {
  const emom = phases({ mode: 'emom' })
  expect(momentAt(emom, 61_000)).toMatchObject({ phase: { round: 2 }, left: 59 })
  expect(momentAt(emom, 15 * 60_000).done).toBe(true)
  const tabata = phases({ mode: 'intervals' })
  expect(momentAt(tabata, 20_000).phase).toMatchObject({ kind: 'rest', round: 1 })
  expect(momentAt(tabata, 30_000).phase).toMatchObject({ kind: 'work', round: 2 })
  expect(tabata.at(-1)).toMatchObject({ kind: 'work', round: 8 })
  expect(phases({ mode: 'intervals', rest: 0 }).every(({ kind }) => kind === 'work')).toBe(true)
})

it('beeps three times before every change, once each', () => {
  const tabata = phases({ mode: 'intervals', leadIn: true, rounds: 2 })
  const cues = []
  for (let ms = 0; ms < 58_000; ms += 100) cues.push(...cuesBetween(tabata, ms, ms + 100))
  const change = (cue: string) => ['tick', 'tick', 'tick', cue]
  // The first beep of the countdown is at its very start, which the runner plays.
  expect(cues).toEqual(['go', 'rest', 'go', 'end'].flatMap(change).slice(1))
  // After the phone was asleep, nothing old.
  expect(cuesBetween(tabata, 0, 45_000)).toEqual([])
  expect(cuesBetween(phases({}), 0, 1000)).toEqual([])
})
