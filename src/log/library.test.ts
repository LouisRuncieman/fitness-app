// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { exerciseKey, properName } from './exercise'
import { addToLibrary, keyNow, libraryName, libraryNames, owned } from './library'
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
  expect(after.map(({ raw_text }) => raw_text)).toEqual(['Jerk Press 3×5 60kg', 'Pull-up 3×5 10kg', 'Squat 3×5 90kg · RPE 7'])
  expect(after[0]).toMatchObject({ id: '0', date: '2026-12-10', original_text: texts[0] })
  expect(renamed(after)).toEqual([])
  expect(unclear([...before.filter(({ id }) => !after.some((entry) => entry.id === id)), ...after]).map(({ text }) => text)).toEqual([texts[7], texts[6], texts[5], texts[2], texts[1]])
})

it('takes a newer list from online, and keeps the one it has if that is broken', async () => {
  const { readList, refreshList, libraryName, libraryNames } = await import('./library')
  const head = 'name,group,two dumbbells,each arm or leg,other names,personal best'
  const bundled = (await import('../../exercises.csv?raw')).default
  expect(readList(bundled).names.length).toBeGreaterThan(200)
  expect(() => readList(`${head}\nSquat,Squat,maybe,,,`)).toThrow()
  expect(() => readList('<html>Not found</html>')).toThrow()
  const answer = (csv: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(csv)))
  answer(`${head}\nSquat,Squat,,,,`)
  await refreshList()
  expect(libraryNames()).toContain('Front Squat')
  answer(`${bundled.trim()}\nSissy Squat,Squat,,yes,sissies,\n`)
  await refreshList()
  expect(libraryName('sissies')).toBe('Sissy Squat')
  expect((await import('./counting')).countingOf('Sissy Squat')).toEqual({ two: false, sides: true })
  // What was logged is never saved again under a name that only the fetched list gives it.
  expect(() => readList(`${head}\nSquat,Squat,,,sq,\nFront Squat,Squat,,,sq,`)).toThrow()
  answer(bundled.replace(/^Front Squat,.*\n/m, '').replace(/^Squat,Squat,,,back squat,yes$/m, 'Squat,Squat,,,back squat; front squat,yes'))
  localStorage.clear()
  await refreshList()
  expect(libraryName('Front Squat')).toBe('Squat')
  const { renamed } = await import('./rename')
  const front = { id: 'a', date: '2026-12-01', logged_at: '', raw_text: 'Front Squat 5×5 60kg', exercise: { name: 'Front Squat', sets: '5', reps: '5', weight: '60' } }
  expect(renamed([front])).toEqual([])
  // Nor by changing its weight.
  const { editEntry } = await import('./log')
  expect(editEntry(front, { ...front.exercise, weight: '65' }).exercise!.name).toBe('Front Squat')
  // An other name that has become an exercise of its own is left alone too.
  answer(`${bundled.replace('military press', 'army press').trim()}\nMilitary Press,Overhead press,,,,\n`)
  localStorage.clear()
  await refreshList()
  expect(renamed([{ ...front, exercise: { ...front.exercise, name: 'Military Press' } }])).toEqual([])
  // Nor once a newer app ships such a list: only words fixed in the app rewrite what was saved.
  vi.doMock('../../exercises.csv?raw', () => ({ default: bundled.replace(/^Front Squat,.*\n/m, '').replace(/^Squat,Squat,,,back squat,yes$/m, 'Squat,Squat,,,back squat; front squat,yes') }))
  vi.resetModules()
  localStorage.clear()
  const later = await import('./rename')
  expect(later.renamed([front])).toEqual([])
  expect(later.renamed([{ ...front, exercise: { ...front.exercise, name: 'Back Squat' } }])[0]!.exercise!.name).toBe('Squat')
  vi.doUnmock('../../exercises.csv?raw')
  vi.unstubAllGlobals()
})
