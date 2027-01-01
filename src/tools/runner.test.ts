// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({ keepOn: vi.fn(async () => {}), play: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({ keepOn: native.keepOn }) }))
vi.mock('./sound', () => ({ allowSound: () => {}, play: native.play }))

async function open() {
  vi.resetModules()
  return import('./runner')
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 })
  vi.clearAllMocks()
  localStorage.clear()
})

it('counts, pauses and carries on, with the screen kept on meanwhile', async () => {
  const clock = await open()
  clock.change({ leadIn: false })
  clock.start()
  expect(native.keepOn).toHaveBeenLastCalledWith({ on: true })
  vi.advanceTimersByTime(5000)
  clock.pause()
  expect(native.keepOn).toHaveBeenLastCalledWith({ on: false })
  vi.advanceTimersByTime(60_000)
  expect(clock.elapsed.value).toBe(5000)
  clock.start()
  vi.advanceTimersByTime(1000)
  expect(clock.elapsed.value).toBe(6000)
})

it('times each round from the end of the countdown', async () => {
  const clock = await open()
  clock.start()
  clock.mark()
  expect(clock.splits.value).toEqual([])
  vi.advanceTimersByTime(33_000)
  clock.mark()
  vi.advanceTimersByTime(20_000)
  clock.mark()
  expect(clock.splits.value).toEqual([30, 20])
  clock.unmark()
  expect(clock.splits.value).toEqual([30])
})

it('is still right after the app was closed', async () => {
  let clock = await open()
  clock.start()
  vi.advanceTimersByTime(5000)
  clock.mark()
  clock = await open()
  vi.advanceTimersByTime(8000)
  expect([clock.elapsed.value, clock.splits.value, clock.isRunning.value]).toEqual([13_000, [2], true])
})

it('ends by itself, and lets the screen go dark', async () => {
  const clock = await open()
  clock.change({ mode: 'amrap', amrap: 60 })
  clock.start()
  vi.advanceTimersByTime(75_000)
  expect([clock.isRunning.value, clock.moment.value.done]).toEqual([false, true])
  expect(native.play).toHaveBeenLastCalledWith('end')
  expect(native.keepOn).toHaveBeenLastCalledWith({ on: false })
  // A last round right on time is added afterwards, once.
  clock.mark()
  clock.mark()
  expect(clock.splits.value).toEqual([60])
})

it('does not count a double tap twice, or miss a beep because of a tap', async () => {
  const clock = await open()
  clock.change({ mode: 'amrap', amrap: 60, leadIn: false })
  clock.start()
  vi.advanceTimersByTime(20_000)
  clock.mark()
  vi.advanceTimersByTime(300)
  clock.mark()
  expect(clock.splits.value).toEqual([20])
  vi.advanceTimersByTime(39_600)
  native.play.mockClear()
  vi.setSystemTime(Date.now() + 150)
  clock.mark()
  expect(native.play).toHaveBeenCalledWith('end')
})

it('can bring back a clock that was cleared, even after closing the app', async () => {
  let clock = await open()
  clock.start()
  vi.advanceTimersByTime(33_000)
  clock.mark()
  clock.pause()
  clock.reset()
  expect(clock.run.value).toBeUndefined()
  clock.start()
  vi.advanceTimersByTime(12_000)
  clock.reset()
  clock = await open()
  clock.bringBack()
  expect([clock.shown.value, clock.splits.value, clock.isRunning.value]).toEqual(['0:30', [30], false])
})

it('lets the screen go dark after hours, but keeps counting', async () => {
  const clock = await open()
  clock.start()
  vi.setSystemTime(Date.now() + 4 * 60 * 60_000)
  vi.advanceTimersByTime(200)
  expect(native.keepOn).toHaveBeenLastCalledWith({ on: false })
  expect(clock.isRunning.value).toBe(true)
})

it('takes the old, longer countdown out of a clock saved before', async () => {
  localStorage.setItem('clock', JSON.stringify({ run: { counted: 40_000, marks: [30_000] } }))
  const clock = await open()
  expect([clock.elapsed.value, clock.splits.value]).toEqual([33_000, [20]])
})

it('ignores damaged storage', async () => {
  for (const text of ['{', '{"settings":{"mode":"x"}}', '{"run":{"counted":"a"}}', 'null']) {
    localStorage.setItem('clock', text)
    const clock = await open()
    expect([clock.settings.value.mode, clock.run.value]).toEqual(['stopwatch', undefined])
  }
})
