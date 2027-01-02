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
  expect(said('plank 1 minute 5 seconds')).toEqual(['Plank 1:05'])
  expect(said('row 2 kilometres in 8 minutes 15 seconds')).toEqual(['Row 8:15 2 km'])
  expect(said('20 minutes of yoga')).toEqual(['Yoga 20 min'])
  expect(said('yoga for 1 hour 10')).toEqual(['Yoga 70 min'])
  expect(said('fifty push ups')).toEqual(['Push-ups 50 reps'])
  expect(said('push ups 50')).toEqual(['Push-ups 50 reps'])
  expect(said('ran 5k')).toEqual(['Ran 5 km'])
  expect(said('row 45 calories')).toEqual(['Row 45 cal'])
  expect(said('row 2 minutes 500 metres 45 calories')).toEqual(['Row 2 min 500 m 45 cal'])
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

it('gives numbers to the name after them', () => {
  const names = [...NAMES, 'Pull-ups']
  expect(said('50 push-ups and 20 pull-ups', names)).toEqual(['Push-ups 50 reps', 'Pull-ups 20 reps'])
  expect(said('50 push ups 20 pull ups', names)).toEqual(['Push-ups 50 reps', 'Pull-ups 20 reps'])
  expect(said('3 sets of 20 push ups and 3 sets of 5 pull ups', names)).toEqual(['Push-ups 3×20', 'Pull-ups 3×5'])
  expect(said('20 minutes of yoga and 20 push-ups')).toEqual(['Yoga 20 min', 'Push-ups 20 reps'])
  expect(said('plank for 1 minute and 20 push-ups')).toEqual(['Plank 1 min', 'Push-ups 20 reps'])
  expect(said('bench press 3 sets of 8 at 60 push ups 30')).toEqual(['Bench press 3×8 60kg', 'Push-ups 30 reps'])
  expect(said('bodyweight squats 3 sets of 20')).toEqual(['Squat 3×20 bodyweight'])
})

it('is not fooled by halves, thousands, paces and watts', () => {
  expect(said('squat 92 1/2 kg 3 sets of 5')).toEqual(['Squat 3×5 92.5kg'])
  expect(said('squat 92½ kg 3 sets of 5')).toEqual(['Squat 3×5 92.5kg'])
  expect(said('yoga for 1 and 1/2 hours')).toEqual(['Yoga 90 min'])
  expect(said('yoga for half an hour')).toEqual(['Yoga 30 min'])
  expect(said('row 2,000 m in 8 minutes')).toEqual(['Row 8 min 2000 m'])
  expect(said('bench press 70 x 8')).toEqual(['Bench press 8 reps 70kg'])
  expect(said('bench press 70 times 8')).toEqual(['Bench press 8 reps 70kg'])
  expect(said('squat 3 sets of 5 at 95 with 2 minute rests')).toEqual(['Squat 3×5 95kg · 2 min rests'])
  expect(said('ran 5 km at 5:30 per km')).toEqual(['Ran 5 km · 5:30 per km'])
  expect(said('bike 30 minutes at 150 watts')).toEqual(['Bike 30 min · 150 watts'])
  expect(said('squat 5 sets of 3 at 80 percent')).toEqual(['Squat 5×3 · 80 percent'])
})

it('reads everyday gym talk', () => {
  const names = [...NAMES, 'Pull-ups', 'Run', 'Deadlift']
  expect(said('yoga for an hour and a half', names)).toEqual(['Yoga 90 min'])
  expect(said('plank for a minute and a half', names)).toEqual(['Plank 1.5 min'])
  expect(said('plank for a minute', names)).toEqual(['Plank 1 min'])
  expect(said('squat 3 sets of 5 at 95 kg and a 20 minute run', names)).toEqual(['Squat 3×5 95kg', 'Run 20 min'])
  expect(said('bench press 3 sets of 8 at 60 kg 20 push-ups', names)).toEqual(['Bench press 3×8 60kg', 'Push-ups 20 reps'])
  expect(said('bench press 3 sets of 8 at 60 kg 3 sets of 10 pull-ups', names)).toEqual(['Bench press 3×8 60kg', 'Pull-ups 3×10'])
  expect(said('run 5 km in 25 minutes 20 push-ups', names)).toEqual(['Run 25 min 5 km', 'Push-ups 20 reps'])
  expect(said('row 5 km 20 minutes yoga 30 minutes', names)).toEqual(['Row 20 min 5 km', 'Yoga 30 min'])
  expect(said('50 push-ups in 5 minutes', names)).toEqual(['Push-ups 50 reps 5 min'])
  expect(said('deadlift 140 for 5', names)).toEqual(['Deadlift 5 reps 140kg'])
})

it('hears "3 by 3" however Android writes it', () => {
  for (const text of ['3 by 3', 'three by three', '3x3', '3 X 3', '3*3', '3/3', '3 buy 3', '3 bye 3', '3-by-3', '3 by free', 'tree by tree', '3 sets by 3 reps', '3 rounds of 3']) expect(said(`squat ${text}`)).toEqual(['Squat 3×3'])
  for (const text of ['3 by 3 by 100', '3 by 3, 100', '3 by 3 100', '3 by 3 at 100', '3 by 3 by 100 kilos']) expect(said(`squat ${text}`)).toEqual(['Squat 3×3 100kg'])
  expect(said('3 by 3 deadlift 5 by 5 squat', ['Squat', 'Deadlift'])).toEqual(['Deadlift 3×3', 'Squat 5×5'])
  expect(said('squat 3 by 3 felt 8/10')).toEqual(['Squat 3×3 · felt 8/10'])
  expect(said('squat 3 by 3 20 push-ups')).toEqual(['Squat 3×3', 'Push-ups 20 reps'])
})

it('takes a slash for sets only right after the name', () => {
  for (const [text, result] of [['squat 3/5 at 80', 'Squat 3×5 80kg'], ['squat 80 kg 3/5', 'Squat 3×5 80kg'], ['squat 3/5 80 kg', 'Squat 3×5 80kg'], ['squat 3/3 RPE 8', 'Squat 3×3 · RPE 8'], ['squat 3/8 each side', 'Squat 3×8 · each side']]) expect(said(text!)).toEqual([result])
  for (const text of ['squat 5 reps felt 5/10', 'squat 100 kg 5 reps, difficulty 6/10', 'run 5 km effort 4/10', 'yoga 20 minutes energy 3/5', 'ran 3/4 mile', '1/2 marathon', 'run on 3/12', 'squat 1/4 depth 3 by 5', 'run 5 km, felt like 4/10', 'yoga 20 minutes, stress 4/10']) {
    expect(said(text).join()).not.toMatch(/[4-6]×10|3×5.*20|3×4|1×|3×12/)
  }
  expect(said('pull-ups 3 by 10, 20, 30').join()).not.toContain('kg')
})
