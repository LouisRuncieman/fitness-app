import { ref } from 'vue'

/*
 * Garmin's data can come from Garmin itself or through Health Connect. With both connected, the user
 * chooses, for each kind, whose numbers count. With one, it is that one. The other still fills in what
 * is missing, such as the heart rate through a workout. With only one of them, steps start from Health Connect: a phone in
 * the pocket counts steps the watch misses, and Health Connect adds the two together.
 */

export type Source = 'garmin' | 'health'
export const SOURCES: Record<Source, string> = { garmin: 'Garmin', health: 'Health Connect' }

/** What can come from either. A night is read as a whole, so all it holds is one kind. */
export const KINDS = { workouts: 'Workouts', sleep: 'Sleep, heart rate asleep, resting heart rate, HRV', body: 'Weight and calories', steps: 'Steps' } as const
export type Kind = keyof typeof KINDS

const KEY = 'sources'
const HEALTH = 'healthConnected'

function read(): Record<Kind, Source> {
  let stored: Partial<Record<Kind, unknown>> = {}
  try {
    stored = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as typeof stored
  } catch {
    // Damaged, so as if nothing was chosen.
  }
  const other = (value: unknown, usual: Source): Source => (value === 'garmin' || value === 'health' ? value : usual)
  return { workouts: other(stored.workouts, 'garmin'), sleep: other(stored.sleep, 'garmin'), body: other(stored.body, 'garmin'), steps: other(stored.steps, 'health') }
}

export const sources = ref(read())

export function chooseSource(kind: Kind, source: Source) {
  sources.value = { ...sources.value, [kind]: source }
  localStorage.setItem(KEY, JSON.stringify(sources.value))
}

/** A second app was connected, so it takes over every kind it has. */
export function lead(source: Source, kinds: readonly Kind[] = Object.keys(KINDS) as Kind[]) {
  for (const kind of kinds) chooseSource(kind, source)
}

/** As last seen, because Garmin may be read before Health Connect has answered. */
export const setHealthConnected = (isOn: boolean) => localStorage.setItem(HEALTH, isOn ? '1' : '0')
const hasNoHealth = () => localStorage.getItem(HEALTH) === '0'

/** Whether Garmin's numbers count, if it is connected: it is chosen, or there is no Health Connect. */
export const fromGarmin = (kind: Kind) => sources.value[kind] === 'garmin' || hasNoHealth()
