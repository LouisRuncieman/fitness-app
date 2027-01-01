import { expect, it } from 'vitest'
import { cleanName, plannedExercise } from './exercise'

it('writes a name one way', () => {
  expect(['jerk press,', 'db bench press', 'clean and jerk'].map(cleanName)).toEqual(['Jerk Press', 'DB Bench Press', 'Clean and Jerk'])
})

it('makes a note only of how it is done, and keeps a complex whole', () => {
  expect(plannedExercise('Jerk press, from rack 3×5')).toMatchObject({ name: 'Jerk Press', notes: 'from rack' })
  expect(plannedExercise('Clean, pull and jerk 5×2').name).toBe('Clean, Pull and Jerk')
  expect(plannedExercise('Easy run, conversational').name).toBe('Easy Run, Conversational')
})
