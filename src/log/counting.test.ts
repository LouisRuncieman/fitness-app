// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { choices, setCounting, timesMoved } from './counting'

afterEach(() => {
  localStorage.clear()
  choices.value = {}
})

const names = ['Back Squat', 'Dumbbell Bench Press', 'Dumbbell Lunge', 'Barbell Lunge', 'Single-arm Dumbbell Row', 'Goblet Squat']

it('doubles for two dumbbells, for each side, or both', () => {
  expect(names.map(timesMoved)).toEqual([1, 2, 4, 2, 2, 1])
})

it('has one switch for each', () => {
  setCounting({ two: false })
  expect(names.map(timesMoved)).toEqual([1, 1, 2, 2, 2, 1])
  setCounting({ two: true, sides: false })
  expect(names.map(timesMoved)).toEqual([1, 2, 2, 1, 1, 1])
})
