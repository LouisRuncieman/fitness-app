import { ref } from 'vue'
import type { Celebration } from './celebrations'

const KEY = 'celebrationsSeen'
const KEPT = 200

function read(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const seenCelebrations = ref(read())
/** Asked for on the Debug page, so it does not count as seen. */
export const forcedCelebration = ref<Celebration>()

export function closeCelebration({ id }: Celebration): void {
  if (forcedCelebration.value) {
    forcedCelebration.value = undefined
    return
  }
  seenCelebrations.value = [...seenCelebrations.value, id].slice(-KEPT)
  try {
    localStorage.setItem(KEY, JSON.stringify(seenCelebrations.value))
  } catch {
    // It is shown once more the next time the app starts, which does no harm.
  }
}
