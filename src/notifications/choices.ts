import { ref } from 'vue'
import settings from '../settings.json'

export interface NotificationChoices {
  /** HH:MM, phone local time. */
  time: string
  /** Weekdays as in Date.getDay(): 0 is Sunday. */
  days: number[]
}

const KEY = 'notifications'
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

export const isTime = (time: unknown): time is string => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

/** Anything missing or damaged falls back to every day at the usual time, never to silence. */
function stored(): NotificationChoices {
  const usual = { time: settings.notificationTime, days: EVERY_DAY }
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<NotificationChoices> | null
    return {
      time: isTime(value?.time) ? value.time : usual.time,
      days: Array.isArray(value?.days) ? EVERY_DAY.filter((day) => value.days!.includes(day)) : usual.days,
    }
  } catch {
    return usual
  }
}

export const choices = ref(stored())

/** Throws if it cannot be stored, because the choice would silently be undone the next time the app opens. */
export function choose(change: Partial<NotificationChoices>): void {
  const next = { ...choices.value, ...change }
  localStorage.setItem(KEY, JSON.stringify(next))
  choices.value = next
}
