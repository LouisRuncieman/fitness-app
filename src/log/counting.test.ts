// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { choices, setCounting, setCountsBoth, timesMoved } from './counting'

afterEach(() => {
  localStorage.clear()
  choices.value = { byName: {} }
})

it('goes by the name: two dumbbells, each side, or both', () => {
  const names = ['Back Squat', 'Dumbbell Bench Press', 'Dumbbell Lunge', 'Single-leg Extension', 'Single-arm Dumbbell Row', 'Goblet Squat', 'Lunge']
  expect(names.map(timesMoved)).toEqual([1, 2, 4, 2, 2, 1, 2])
})

it('takes the owner’s word, and can count only what is written', () => {
  setCounting('Lunges', { two: true, sides: true })
  expect(timesMoved('lunge')).toBe(4)
  setCountsBoth(false)
  expect(timesMoved('lunge')).toBe(1)
})
