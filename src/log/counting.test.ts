import { expect, it } from 'vitest'
import { timesMoved } from './counting'

it('doubles for two dumbbells, for each side, or both', () => {
  const names = ['Back Squat', 'Dumbbell Bench Press', 'Dumbbell Lunge', 'Barbell Lunge', 'Single-arm Dumbbell Row', 'Goblet Squat']
  expect(names.map(timesMoved)).toEqual([1, 2, 4, 2, 2, 1])
})

it('takes cables, machines and plates as one weight, and two kettlebells as two', () => {
  expect(['Cable Lateral Raise', 'Machine Lateral Raise', 'Plate Front Raise', 'Double Kettlebell Front Squat', 'Lateral Raise'].map(timesMoved)).toEqual([1, 1, 1, 2, 2])
})
