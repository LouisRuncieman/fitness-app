import { ref } from 'vue'
import settings from '../settings.json'

export interface NotificationChoices {
  /** HH:MM, phone local time. */
  time: string
  /** Follow the program, or the weekdays in `days`. */
  mode: 'program' | 'days'
  /** With the program: also on days without a session, including those after it ends. */
  restDays: boolean
  /** Add a stoic or motivating line. */
  lines: boolean
  /** Weekdays as in Date.getDay(): 0 is Sunday. */
  days: number[]
}

const KEY = 'notifications'
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

export const isTime = (time: unknown): time is string => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

/** Anything missing or damaged falls back to a notification every day at the usual time, never to silence. */
function stored(): NotificationChoices {
  const usual: NotificationChoices = { time: settings.notificationTime, mode: 'program', restDays: true, lines: true, days: EVERY_DAY }
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<NotificationChoices> | null
    const days = Array.isArray(value?.days) ? EVERY_DAY.filter((day) => value.days!.includes(day)) : usual.days
    // Version 0.0.16 only had days. Every day there is the same as the program with rest days.
    const oldMode = days.length < EVERY_DAY.length ? 'days' : 'program'
    return {
      time: isTime(value?.time) ? value.time : usual.time,
      mode: value?.mode === 'days' || value?.mode === 'program' ? value.mode : oldMode,
      restDays: value?.restDays !== false,
      lines: value?.lines !== false,
      days,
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
