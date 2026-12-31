import { computed, ref } from 'vue'
import { plansLoaded, programError, schedule } from '../program/current'
import { localDate } from '../program/program'
import settings from '../settings.json'
import { choices } from './choices'
import type { Line } from './lines'
import { lineFor } from './plan'

const KEY = 'lineSeen'

/** The line that the notification of this day has. Undefined if lines are off, or its plan is not known yet. */
export const dayLine = (date: string): Line | undefined =>
  choices.value.lines && plansLoaded.value && !programError.value && schedule.value.length > 0 ? lineFor(schedule.value, date) : undefined

const seen = ref(localStorage.getItem(KEY))
const now = ref(new Date())

/** Whether today's line is still to be shown over the app. Not at night, or a look at 1:00 would use it up. */
export const isLineDue = computed(() => now.value.getHours() >= settings.morningFrom && seen.value !== localDate(now.value))
/** Asked for on the Debug page, whatever the time and whether or not it was seen. */
export const isLineForced = ref(false)
export const showLineNow = () => void (isLineForced.value = dayLine(localDate(new Date())) !== undefined)
export const isMorning = computed(() => now.value.getHours() < 12)

export const checkTime = () => void (now.value = new Date())

export function markSeen(): void {
  const wasForced = isLineForced.value
  isLineForced.value = false
  // Trying it out at night must not use up the real one.
  if (wasForced && !isLineDue.value) return
  seen.value = localDate(now.value)
  try {
    localStorage.setItem(KEY, seen.value)
  } catch {
    // It is shown once more the next time the app starts, which does no harm.
  }
}
