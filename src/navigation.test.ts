// @vitest-environment happy-dom
import { nextTick } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'
import { useNavigation } from './navigation'

let scrollY = 0
beforeEach(() => {
  scrollY = 0
  Object.defineProperty(window, 'scrollY', { get: () => scrollY, configurable: true })
  window.scrollTo = ((_x: number, y: number) => (scrollY = y)) as unknown as typeof window.scrollTo
})

it('goes back page by page, to where each was scrolled', async () => {
  const { view, date, go, back, onPageReady } = useNavigation('2026-12-30')
  go('all', '2026-12-30')
  scrollY = 400
  go('day', '2026-12-28')
  expect([view.value, date.value, scrollY]).toEqual(['day', '2026-12-28', 0])
  expect(back()).toBe(true)
  await nextTick()
  expect([view.value, date.value, scrollY]).toEqual(['all', '2026-12-30', 400])
  // The page was still too short to scroll that far until its log was read.
  scrollY = 0
  onPageReady()
  expect(scrollY).toBe(400)
  expect([back(), view.value, back()]).toEqual([true, 'home', false])
})

it('goes to the usual place of a page, unless Back led to it', () => {
  const { go, back, onPageReady } = useNavigation('2026-12-30')
  let usual = 0
  go('all', '2026-12-30')
  onPageReady(() => usual++)
  go('day', '2026-12-28')
  back()
  // It was at the top, and stays there.
  onPageReady(() => usual++)
  expect(usual).toBe(1)
})

it('does not count the page that is already open, and forgets the way back at a fresh start', () => {
  const { view, date, go, back, startAt } = useNavigation('2026-12-30')
  go('home', '2026-12-30')
  expect(back()).toBe(false)
  go('settings', '2026-12-30')
  startAt('day', '2026-12-31')
  // Home is behind it, not the settings.
  expect([date.value, back(), view.value, back()]).toEqual(['2026-12-31', true, 'home', false])
  go('settings', '2026-12-31')
  startAt('home', '2026-12-31')
  expect(back()).toBe(false)
})

it('comes back to the page it was closed on, for a while and on the same day', () => {
  const left = useNavigation('2026-12-30')
  left.go('day', '2026-12-28')
  left.remember()
  const again = useNavigation('2026-12-30')
  again.recall()
  expect([again.view.value, again.date.value]).toEqual(['day', '2026-12-28'])
  expect(again.back()).toBe(true)
  expect(again.view.value).toBe('home')
  const nextDay = useNavigation('2026-12-31')
  nextDay.recall()
  expect(nextDay.view.value).toBe('home')
  vi.useFakeTimers()
  vi.setSystemTime(Date.now() + 2 * 60 * 60_000)
  const later = useNavigation('2026-12-30')
  later.recall()
  expect(later.view.value).toBe('home')
  vi.useRealTimers()
  localStorage.clear()
})
