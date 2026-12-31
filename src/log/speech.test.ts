import { expect, it } from 'vitest'
import { formatExercise } from './exercise'
import { parseSpoken } from './speech'

const NAMES = ['Squat', 'Bench press', 'Push-ups', 'Row', 'DB row', 'Plank', 'Yoga']
const said = (text: string, names = NAMES) => parseSpoken(text, names).map(({ exercise }) => formatExercise(exercise))

it('reads lifts, in words or digits', () => {
  expect(said('squat three sets of five at ninety two point five kilos RPE eight')).toEqual(['Squat 3×5 92.5kg · RPE 8'])
  expect(said('Squat 3 sets of 5 at 95')).toEqual(['Squat 3×5 95kg'])
  expect(said('i did bench press 3 by 8 with 60 kg')).toEqual(['Bench press 3×8 60kg'])
  expect(said('deadlift five reps at a hundred and forty kilos')).toEqual(['Deadlift 5 reps 140kg'])
  expect(said('squat 3 sets of 8 to 10 reps at 80 and a half kilograms')).toEqual(['Squat 3×8–10 80.5kg'])
  expect(said('squat 3 x 5 at 225 pounds')).toEqual(['Squat 3×5 225 lb'])
})

it('reads times, distances and plain counts', () => {
  expect(said('plank three sets of forty five seconds')).toEqual(['Plank 3 sets 45 sec'])
  expect(said('plank one minute thirty seconds')).toEqual(['Plank 1:30'])
  expect(said('row 2 kilometres in 8 minutes 15 seconds')).toEqual(['Row 8:15 2 km'])
  expect(said('20 minutes of yoga')).toEqual(['Yoga 20 min'])
  expect(said('yoga for 1 hour 10')).toEqual(['Yoga 70 min'])
  expect(said('fifty push ups')).toEqual(['Push-ups 50 reps'])
  expect(said('push ups 50')).toEqual(['Push-ups 50 reps'])
  expect(said('ran 5k')).toEqual(['Ran 5 km'])
  expect(said('row 45 calories')).toEqual(['Row 45 cal'])
})

it('hears where the next exercise starts', () => {
  expect(said('squat 3 sets of 5 at 95 then bench press 3 sets of 8 at 60 and then plank 1 minute')).toEqual(['Squat 3×5 95kg', 'Bench press 3×8 60kg', 'Plank 1 min'])
  // Nobody says "then" every time.
  expect(said('squat 3 sets of 5 at 95 kilos bench press 3 sets of 8 at 60 kilos and push ups 30')).toEqual(['Squat 3×5 95kg', 'Bench press 3×8 60kg', 'Push-ups 30 reps'])
  expect(said('20 minutes yoga')).toEqual(['Yoga 20 min'])
  expect(said('squat 3 sets of 5 dumbbell row 3 sets of 8')).toHaveLength(1)
  expect(said('')).toEqual([])
})

it('keeps what it does not understand', () => {
  expect(said('squat 3 sets of 5 at 95 felt really strong')).toEqual(['Squat 3×5 95kg · felt really strong'])
  expect(said('squat 3 sets of 5 at 95 with 2 minutes rest')).toEqual(['Squat 3×5 95kg · 2 min rest'])
  expect(said('one arm row 3 sets of 8 at 24 kilos each side')).toEqual(['One arm row 3×8 24kg · each side'])
  expect(said('squat 5 at 60 kilos 5 at 80 kilos')).toEqual(['Squat · 5 at 60 kg 5 at 80 kg'])
  expect(said('12 15')).toEqual(['12 15'])
})
