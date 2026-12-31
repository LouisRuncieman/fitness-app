import { expect, it } from 'vitest'
import { moved, placeAt } from './reorder'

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
