import { ref } from 'vue'

/*
 * Garmin's data can come from Garmin itself or through Health Connect. With both connected, the user
 * chooses whose numbers count. With one, it is that one. The other still fills in what is missing, such
 * as the heart rate through a workout. Steps are apart: a phone in the pocket counts steps the watch
 * misses, and Health Connect adds the two together, so the choice does not move them.
 */

export type Source = 'garmin' | 'health'
export const SOURCES: Record<Source, string> = { garmin: 'Garmin', health: 'Health Connect' }

/** Each kind was chosen by itself before. It is still saved like that, so backups work either way round. */
const KEY = 'sources'
const HEALTH = 'healthConnected'

function read(): Record<string, unknown> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, unknown>
  } catch {
    // Damaged, so as if nothing was chosen.
    return {}
  }
}

/** Where the kinds differed, the choice for workouts counts for all that the choice covers. */
export const preferred = ref<Source>(read().workouts === 'health' ? 'health' : 'garmin')

/** From Health Connect, unless Garmin was chosen for them before. */
export const stepsSource = (): Source => (read().steps === 'garmin' ? 'garmin' : 'health')

export function chooseSource(source: Source) {
  preferred.value = source
  localStorage.setItem(KEY, JSON.stringify({ workouts: source, sleep: source, steps: stepsSource(), body: source }))
}

/** Saves one choice over mixed ones. True if Garmin now counts for more than before, so it has to be read again. */
export function settleSources(): boolean {
  if (localStorage.getItem(KEY) === null) return false
  const stored = read()
  if ([stored.workouts, stored.sleep, stored.body].every((source) => source === preferred.value)) return false
  chooseSource(preferred.value)
  return preferred.value === 'garmin'
}

/** As last seen, because Garmin may be read before Health Connect has answered. */
export const setHealthConnected = (isOn: boolean) => localStorage.setItem(HEALTH, isOn ? '1' : '0')
const hasNoHealth = () => localStorage.getItem(HEALTH) === '0'

/** Whether Garmin's numbers count, if it is connected: it is preferred, or there is no Health Connect. */
export const fromGarmin = () => preferred.value === 'garmin' || hasNoHealth()
export const stepsFromGarmin = () => stepsSource() === 'garmin' || hasNoHealth()
