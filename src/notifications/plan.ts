import { addDays, EFFORT_LABELS, localDate, type ProgramDay } from '../program/program'
import settings from '../settings.json'
import { lineFor } from './lines'
import { isTime, type NotificationChoices } from './choices'

export interface PlannedNotification {
  id: number
  title: string
  body: string
  at: Date
}

/** Enough to keep going for a while if the app is not opened. Each opening tops it up. */
const DAYS_AHEAD = 28

/** The date as a number, e.g. 20270101, so rescheduling a day replaces it. */
const dayId = (date: string) => Number(date.replace(/-/g, ''))

/**
 * One notification for each chosen day whose time has not passed yet, in phone local time. On a day
 * without a session it asks for the daily minimum, because there is something to do every day.
 */
export function planNotifications(program: ProgramDay[], { time, mode, restDays, lines, days }: NotificationChoices, now: Date): PlannedNotification[] {
  if (!isTime(time)) throw new Error(`Invalid notification time: "${time}"`)
  const today = localDate(now)
  const lastDay = program.at(-1)?.date ?? ''
  return Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index))
    .map((date) => {
      const day = program.find((candidate) => candidate.date === date)
      const isRestDay = !day && date < lastDay
      const what = day
        ? `Minimum: ${day.minimum}\nGoal: ${day.goal}`
        : `At least ${settings.minimumMinutes} minutes, and make it hard.`
      const kind = isRestDay ? 'rest' : day?.effort === 3 ? 'big' : 'any'
      return {
        id: dayId(date),
        title: day ? `${day.session} · ${EFFORT_LABELS[day.effort]}` : isRestDay ? 'Rest day' : 'Time to train',
        body: lines ? `${what}\n\n${lineFor(date, kind)}` : what,
        // No time zone, so this is read as local time.
        at: new Date(`${date}T${time}:00`),
        hasSession: day !== undefined,
      }
    })
    .filter(({ at, hasSession }) => at > now && (mode === 'days' ? days.includes(at.getDay()) : hasSession || restDays))
    .map(({ id, title, body, at }) => ({ id, title, body, at }))
}

/**
 * Pending notifications to cancel: finished days and days no longer chosen. Today's can be kept
 * once its time has passed, because Android may still be about to deliver it late.
 */
export function findLeftovers(pendingIds: number[], planned: PlannedNotification[], now: Date, keepToday: boolean) {
  const keep = new Set(planned.map(({ id }) => id))
  if (keepToday) keep.add(dayId(localDate(now)))
  return pendingIds.filter((id) => isDayId(id) && !keep.has(id))
}

const isDayId = (id: number) => id >= 20_000_101 && id <= 99_991_231
