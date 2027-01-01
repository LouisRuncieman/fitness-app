import { ref } from 'vue'

/*
 * Garmin's data can come from Garmin itself or through Health Connect. With both connected, the user
 * chooses whose numbers count. With one, it is that one. The other still fills in what is missing, such
 * as the heart rate through a workout.
 */

export type Source = 'garmin' | 'health'
export const SOURCES: Record<Source, string> = { garmin: 'Garmin', health: 'Health Connect' }

/** Each kind was chosen by itself before. It is still saved like that, so backups work either way round. */
const SUBJECTS = ['workouts', 'sleep', 'steps', 'body'] as const
const KEY = 'sources'
const HEALTH = 'healthConnected'

const all = (source: Source) => JSON.stringify(Object.fromEntries(SUBJECTS.map((subject) => [subject, source])))

/** Where the kinds differed, the choice for workouts counts for all of them. */
function load(): Source {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    return stored.workouts === 'health' ? 'health' : 'garmin'
  } catch {
    // Damaged, so as if nothing was chosen.
    return 'garmin'
  }
}

export const preferred = ref(load())

export function chooseSource(source: Source) {
  preferred.value = source
  localStorage.setItem(KEY, all(source))
}

/** Saves one choice over mixed ones. True if Garmin now counts for more than before, so it has to be read again. */
export function settleSources(): boolean {
  const stored = localStorage.getItem(KEY)
  if (stored === null || stored === all(preferred.value)) return false
  chooseSource(preferred.value)
  return preferred.value === 'garmin'
}

/** As last seen, because Garmin may be read before Health Connect has answered. */
export const setHealthConnected = (isOn: boolean) => localStorage.setItem(HEALTH, isOn ? '1' : '0')

/** Whether Garmin's numbers count, if it is connected: it is preferred, or there is no Health Connect. */
export const fromGarmin = () => preferred.value === 'garmin' || localStorage.getItem(HEALTH) === '0'
