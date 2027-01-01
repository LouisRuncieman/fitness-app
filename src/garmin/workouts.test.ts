import { expect, it } from 'vitest'
import { workoutsFrom } from './workouts'

const kindOf = (activityName: string, typeKey: string) =>
  workoutsFrom([{ activityName, activityType: { typeKey }, startTimeGMT: '2026-12-30 10:00:00', startTimeLocal: '2026-12-30 10:00:00', duration: 1800 }])[0]?.kind

it('knows calisthenics by its name, but a run stays a run and a walk does not count', () => {
  expect([kindOf('Calisthenics', 'other'), kindOf('Calisthenics', 'strength_training')]).toEqual(['calisthenics', 'calisthenics'])
  expect([kindOf('Run + calisthenics', 'running'), kindOf('Walk to calisthenics', 'walking'), kindOf('Gym', 'strength_training')]).toEqual(['running', undefined, 'strengthTraining'])
})
