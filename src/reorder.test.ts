// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { HOLD_MS, moved, placeAt } from './reorder'
import LoggedList from './screens/LoggedList.vue'

afterEach(() => vi.useRealTimers())

it('moves an item up and down', () => {
  expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
  expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c'])
})

it('changes places once the other item is half passed', () => {
  const boxes = [{ top: 0, height: 100 }, { top: 100, height: 40 }, { top: 140, height: 100 }]
  expect([0, 15, 25, 95, 500].map((dy) => placeAt(boxes, 0, dy))).toEqual([0, 0, 1, 2, 2])
  expect([-10, -25, -95, -500].map((dy) => placeAt(boxes, 2, dy))).toEqual([2, 1, 0, 0])
})

/** The first of two, held for so long and with the finger wandering that far meanwhile, and then dragged down past the other. */
async function drag(held: number, wander = 0) {
  vi.useFakeTimers()
  Element.prototype.getBoundingClientRect = function () {
    return { top: this.textContent!.includes('Squat') ? 0 : 100, height: 100 } as DOMRect
  }
  const place = vi.fn(async (_: { lines: { id: string }[] }[]) => {})
  const entries = ['Squat', 'Plank'].map((raw_text) => ({ id: raw_text, date: '2026-12-31', logged_at: '', raw_text }))
  const wrapper = mount(LoggedList, { props: { entries, disabled: false, editing: false, locked: false, place } })
  const event = (type: string, clientY: number) => Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: 0, clientY })
  wrapper.find('[aria-label^=Move]').element.dispatchEvent(event('pointerdown', 20))
  if (wander) window.dispatchEvent(event('pointermove', 20 + wander))
  vi.advanceTimersByTime(held)
  await wrapper.vm.$nextTick()
  const isLoose = wrapper.find('.is-dragged').exists()
  window.dispatchEvent(event('pointermove', 150))
  const move = new Event('touchmove', { cancelable: true })
  wrapper.find('[aria-label^=Move]').element.dispatchEvent(move)
  window.dispatchEvent(event('pointerup', 150))
  wrapper.unmount()
  return { isLoose, isPageHeld: move.defaultPrevented, moves: place.mock.calls.map(([places]) => places.map(({ lines }) => lines[0]!.id)) }
}

it('moves an item only after its handle was held', async () => {
  expect(await drag(HOLD_MS, 4)).toEqual({ isLoose: true, isPageHeld: true, moves: [['Plank', 'Squat']] })
  const nothing = { isLoose: false, isPageHeld: false, moves: [] }
  expect(await drag(HOLD_MS - 50)).toEqual(nothing)
  // Scrolling the page with a finger that landed on the handle.
  expect(await drag(HOLD_MS * 3, 30)).toEqual(nothing)
})
