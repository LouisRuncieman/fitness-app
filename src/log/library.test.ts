// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { exerciseKey, properName } from './exercise'
import { addToLibrary, keyNow, libraryName, libraryNames, owned } from './library'
import { renamed } from './rename'

afterEach(() => {
  localStorage.clear()
  owned.value = { added: [], aliases: {} }
})

it('has one name for the ways of writing an exercise, and does not guess', () => {
  expect(['db bench press', 'Push ups', 'rdl', 'S2OH', 'back squats'].map(libraryName)).toEqual(['Dumbbell Bench Press', 'Push-up', 'Romanian Deadlift', 'Shoulder to Overhead', 'Squat'])
  expect(['back squat', 'Row', 'lunges', 'bench', 'Pull Squat', 'Press'].map(libraryName)).toEqual(['Squat', 'Rowing Machine', 'Barbell Lunge', 'Bench Press', 'Pull Squat', undefined])
  expect(properName('zercher squat,')).toBe('Zercher Squat')
})

it('rewrites old entries to the name in the list, and keeps the old wording', () => {
  const entry = { id: '1', date: '2026-12-29', logged_at: '', raw_text: 'lunge 3×10 100kg', exercise: { name: 'lunge', sets: '3', reps: '10', weight: '100' } }
  const [next] = renamed([entry])
  expect(next).toMatchObject({ id: '1', raw_text: 'Barbell Lunge 3×10 100kg', original_text: 'lunge 3×10 100kg' })
  expect(renamed([next!])).toEqual([])
  expect(exerciseKey('lunges')).toBe(exerciseKey('Barbell Lunge'))
})

it('takes the owner’s own exercises', () => {
  expect(libraryName('sissy squat')).toBeUndefined()
  addToLibrary('Sissy Squat')
  expect([libraryName('sissy squats'), libraryNames().includes('Sissy Squat')]).toEqual(['Sissy Squat', true])
})

it('leaves every name of the library as it is, so nothing is rewritten twice', () => {
  expect(libraryNames().filter((name) => properName(name) !== name)).toEqual([])
})

it('finds a key saved before, also for a name ending in "ss"', () => {
  expect(['legpres', 'pushpres', 'dbshoulderpres', 'madeupmovepres'].map(keyNow)).toEqual(['legpres', 'pushpres', 'dumbbellshoulderpres', 'madeupmovepres'])
})

it('follows what the owner once pointed at, under its new name', () => {
  owned.value = { added: [], aliases: { squat: 'Back Squat', legday: 'Front Squat' } }
  expect(['Squat', 'leg day'].map(libraryName)).toEqual(['Squat', 'Front Squat'])
})

it('never sends a shipped name elsewhere, so renaming twice changes nothing more', () => {
  owned.value = { added: [], aliases: { squat: 'Goblet Squat' } }
  expect(['back squat', 'Squat'].map(libraryName)).toEqual(['Squat', 'Squat'])
})
