import { ref } from 'vue'

/*
 * Garmin's data can come from Garmin itself or through Health Connect. For each kind, the user chooses
 * whose numbers count once Garmin is connected. Until then, everything comes from Health Connect. The
 * other one still fills in what is missing, such as the heart rate through a workout.
 */

export type Source = 'garmin' | 'health'
export type Subject = 'workouts' | 'sleep' | 'steps' | 'body'
export const SOURCES: Record<Source, string> = { garmin: 'Garmin', health: 'Health Connect' }
export const SUBJECTS: Record<Subject, string> = { workouts: 'Workouts', sleep: 'Sleep and HRV', steps: 'Steps', body: 'Weight, calories and more' }

/** A phone in the pocket counts steps the watch misses, and Health Connect adds the two together. */
const DEFAULTS: Record<Subject, Source> = { workouts: 'garmin', sleep: 'garmin', steps: 'health', body: 'garmin' }
const KEY = 'sources'

function load(): Record<Subject, Source> {
  const chosen = { ...DEFAULTS }
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    for (const subject of Object.keys(SUBJECTS) as Subject[]) if (Object.hasOwn(SOURCES, String(stored[subject]))) chosen[subject] = stored[subject] as Source
  } catch {
    // Damaged, so as if nothing was chosen.
  }
  return chosen
}

export const sources = ref(load())

export function chooseSource(subject: Subject, source: Source) {
  sources.value = { ...sources.value, [subject]: source }
  localStorage.setItem(KEY, JSON.stringify(sources.value))
}
