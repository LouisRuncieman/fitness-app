// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { exerciseKey, properName } from './exercise'
import { keyNow, libraryName, libraryNames, owned, sameAs } from './library'
import { renamed } from './rename'

afterEach(() => {
  localStorage.clear()
  owned.value = { added: [], aliases: {} }
})

it('has one name for the ways of writing an exercise, and does not guess', () => {
  expect(['db bench press', 'Push ups', 'rdl', 'S2OH', 'back squats'].map(libraryName)).toEqual(['Dumbbell Bench Press', 'Push-up', 'Romanian Deadlift', 'Shoulder to Overhead', 'Back Squat'])
  expect(['Squat', 'Lunge', 'bench', 'Pull Squat'].map(libraryName)).toEqual([undefined, undefined, undefined, 'Pull Squat'])
  expect(properName('zercher squat,')).toBe('Zercher Squat')
})

it('rewrites old entries once the owner has said, and keeps the old wording', () => {
  const entry = { id: '1', date: '2026-12-29', logged_at: '', raw_text: 'lunge 3×10 100kg', exercise: { name: 'lunge', sets: '3', reps: '10', weight: '100' } }
  sameAs('Lunge', 'Barbell Lunge')
  const [next] = renamed([entry])
  expect(next).toMatchObject({ id: '1', raw_text: 'Barbell Lunge 3×10 100kg', original_text: 'lunge 3×10 100kg' })
  expect(renamed([next!])).toEqual([])
  expect(exerciseKey('lunges')).toBe(exerciseKey('Barbell Lunge'))
})

it('leaves every name of the library as it is, so nothing is rewritten twice', () => {
  expect(libraryNames().filter((name) => properName(name) !== name)).toEqual([])
})

it('finds a key saved before, also for a name ending in "ss"', () => {
  expect(['legpres', 'pushpres', 'dbshoulderpres', 'madeupmovepres'].map(keyNow)).toEqual(['legpres', 'pushpres', 'dumbbellshoulderpres', 'madeupmovepres'])
})
