// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { HOLD_MS, landingAt, moved } from './reorder'
import LoggedList from './screens/LoggedList.vue'

afterEach(() => vi.useRealTimers())

it('moves an item up and down', () => {
  expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
  expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c'])
})

it('goes past an item once the finger is over its middle, or joins one that can be joined', () => {
  const boxes = [{ top: 0, height: 100 }, { top: 100, height: 40 }, { top: 140, height: 100 }]
  expect([20, 110, 125, 200, 500].map((y) => landingAt(boxes, 0, y).to)).toEqual([0, 0, 1, 2, 2])
  expect([150, 125, 110, 40, -50].map((y) => landingAt(boxes, 2, y).to)).toEqual([2, 2, 1, 0, 0])
  const onto = (from: number, y: number) => landingAt(boxes, from, y, (index) => index !== 1)
  expect([150, 190, 230].map((y) => onto(0, y))).toEqual([{ to: 1 }, { to: 1, onto: 2 }, { to: 2 }])
  expect([90, 50, 10].map((y) => onto(2, y))).toEqual([{ to: 1 }, { to: 1, onto: 0 }, { to: 0 }])
})

/** The first of two, held for so long and with the finger wandering that far meanwhile, and then dragged down past the other. */
async function drag(held: number, wander = 0, end = 190) {
  vi.useFakeTimers()
  Element.prototype.getBoundingClientRect = function () {
    return { top: this.textContent!.includes('Squat') ? 0 : 100, height: 100 } as DOMRect
  }
  const place = vi.fn(async (_: { lines: { id: string }[]; circuit?: string }[]) => {})
  const entries = ['Squat', 'Plank'].map((raw_text) => ({ id: raw_text, date: '2026-12-31', logged_at: '', raw_text }))
  const wrapper = mount(LoggedList, { props: { entries, disabled: false, locked: false, place, last: () => undefined, names: [] } })
  const event = (type: string, clientY: number) => Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: 0, clientY })
  wrapper.find('[aria-label^=Move]').element.dispatchEvent(event('pointerdown', 20))
  if (wander) window.dispatchEvent(event('pointermove', 20 + wander))
  vi.advanceTimersByTime(held)
  // Once to close what is open, and once to come loose.
  for (let tick = 0; tick < 3; tick++) await wrapper.vm.$nextTick()
  const isLoose = wrapper.find('.is-dragged').exists()
  window.dispatchEvent(event('pointermove', end))
  const move = new Event('touchmove', { cancelable: true })
  wrapper.find('[aria-label^=Move]').element.dispatchEvent(move)
  window.dispatchEvent(event('pointerup', end))
  wrapper.unmount()
  const circuits = place.mock.calls.map(([places]) => new Set(places.map(({ circuit }) => circuit)).size === 1 && !!places[0]!.circuit)
  return { circuits, isLoose, isPageHeld: move.defaultPrevented, moves: place.mock.calls.map(([places]) => places.map(({ lines }) => lines[0]!.id)) }
}

it('moves an item only after its handle was held', async () => {
  expect(await drag(HOLD_MS, 4)).toEqual({ circuits: [false], isLoose: true, isPageHeld: true, moves: [['Plank', 'Squat']] })
  const nothing = { circuits: [], isLoose: false, isPageHeld: false, moves: [] }
  expect(await drag(HOLD_MS - 50)).toEqual(nothing)
  // Scrolling the page with a finger that landed on the handle.
  expect(await drag(HOLD_MS * 3, 30)).toEqual(nothing)
})

it('makes a circuit of two exercises when one is dropped on the other', async () => {
  expect(await drag(HOLD_MS, 0, 150)).toMatchObject({ circuits: [true], moves: [['Plank', 'Squat']] })
})
