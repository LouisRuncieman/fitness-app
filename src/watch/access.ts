import { Health } from '@capgo/capacitor-health'
import { MEASURE_DATA } from '../body/health'
import { NIGHT_DATA } from '../recovery/sync'
import { WORKOUT_DATA } from './watch'

/** Asks for everything at once. Android stops asking after two refusals, so its settings page is the fallback. */
export async function requestHealthAccess(): Promise<void> {
  await Health.requestAuthorization({ read: [...new Set([...WORKOUT_DATA, ...NIGHT_DATA, 'steps' as const, ...MEASURE_DATA])] })
}
