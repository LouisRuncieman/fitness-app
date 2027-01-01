// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { exerciseKey, properName } from './exercise'
import { addToLibrary, keyNow, libraryName, libraryNames, owned } from './library'
import { createEntry, editEntry } from './log'
import { renamed, unclear } from './rename'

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

it('puts right old entries of only words, and lists those it cannot be sure of', () => {
  const old = (raw_text: string, index: number) => ({ id: `${index}`, date: `2026-12-1${index}`, logged_at: '', raw_text })
  const texts = ['Jerk press, 3×5 60kg', 'Row: 2 min warm up. 45 Cals', 'Felt odd today', 'Pull-ups 3×5 10kg', 'Squat 3×5 90kg RPE 7', 'Row 3×10 60kg', 'Pull-ups 3×8 20kg band assisted', 'Run 5 km 5:30/km']
  const before = texts.map(old)
  const after = renamed(before)
  expect(after.map(({ raw_text }) => raw_text)).toEqual(['Jerk Press 3×5 60kg', 'Weighted Pull-up 3×5 10kg', 'Squat 3×5 90kg · RPE 7'])
  expect(after[0]).toMatchObject({ id: '0', date: '2026-12-10', original_text: texts[0] })
  expect(renamed(after)).toEqual([])
  expect(unclear([...before.filter(({ id }) => !after.some((entry) => entry.id === id)), ...after]).map(({ text }) => text)).toEqual([texts[7], texts[6], texts[5], texts[2], texts[1]])
})

it('calls a pull-up with a weight a weighted one, and only then', () => {
  const nameOf = (name: string, weight?: string) => createEntry('1', '2027-01-01', new Date(), { name, reps: '5', ...(weight && { weight }) }).exercise!.name
  expect(['10', '+2.5 kg', 'bodyweight + 10', 'bodyweight', '-20', '0', undefined].map((weight) => nameOf('pull ups', weight))).toEqual(['Weighted Pull-up', 'Weighted Pull-up', 'Weighted Pull-up', 'Pull-up', 'Pull-up', 'Pull-up', 'Pull-up'])
  expect([nameOf('Dips', '10'), nameOf('Ring Dip', '10')]).toEqual(['Weighted Dip', 'Ring Dip'])
})

it('takes the body’s own weight off a pull-up, and asks about a dip', () => {
  const old = (name: string, weight: string) => ({ id: name + weight, date: '2026-12-10', logged_at: '', raw_text: `${name} 3×8 ${weight}kg`, exercise: { name, sets: '3', reps: '8', weight } })
  const [pullUp, words, dip] = [old('Pull-up', '80'), { id: 'w', date: '2026-12-10', logged_at: '', raw_text: 'Pull ups 3×8 79.5kg' }, old('Dip', '80')]
  const next = renamed([pullUp, words, dip])
  expect(next.map(({ raw_text, original_text }) => [raw_text, original_text])).toEqual([['Pull-up 3×8', 'Pull-up 3×8 80kg'], ['Pull-up 3×8', 'Pull ups 3×8 79.5kg']])
  expect(renamed(['70', '72.5', '100'].map((kg) => old('Chin-up', kg))).map(({ exercise }) => exercise!.weight)).toEqual([undefined, undefined, undefined])
  expect(renamed([old('Pull-up', '50')])[0]!.exercise).toMatchObject({ name: 'Weighted Pull-up', weight: '50' })
  expect(renamed(next)).toEqual([])
  expect(unclear([...next, dip]).map(({ text }) => text)).toEqual(['Dip 3×8 80kg'])
  // Another heavy weight may have been on a belt.
  const heavy = old('Pull-up', '60')
  expect([renamed([heavy]), unclear([heavy]).length, unclear([old('Weighted Pull-up', '60')]).length]).toEqual([[], 1, 0])
  const band = old('Pull-up', '20')
  expect(renamed([{ ...band, exercise: { ...band.exercise, notes: 'band assisted' } }])).toEqual([])
  // Only then. A heavy one from now on is a heavy one.
  expect(renamed([{ ...pullUp, date: '2027-01-02' }])[0]!.exercise).toMatchObject({ name: 'Weighted Pull-up', weight: '80' })
  expect(createEntry('1', '2027-03-01', new Date(), { name: 'Pull-up', weight: '75' }).exercise).toMatchObject({ name: 'Weighted Pull-up', weight: '75' })
  // Something else about it changes, and the question stays.
  expect(editEntry(heavy, { ...heavy.exercise, rpe: '8' }).exercise).toMatchObject({ name: 'Pull-up', weight: '60', rpe: '8' })
})
