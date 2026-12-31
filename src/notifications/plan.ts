import { addDays, EFFORT_LABELS, localDate, type ProgramDay } from '../program/program'
import settings from '../settings.json'
import { asText, lineAt, type Line, type LineKind } from './lines'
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

/** Big days and rest days count their own kind, or a regular pattern could give each the same line. */
function linePosition(program: ProgramDay[], date: string, kind: LineKind): number {
  const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
  const before = program.filter((day) => day.date < date)
  if (kind === 'big') return before.filter(({ effort }) => effort === 3).length
  if (kind === 'rest' && before.length > 0) return dayNumber(date) - dayNumber(before[0]!.date) - before.length
  return dayNumber(date)
}

const isRest = (program: ProgramDay[], date: string) => date < (program.at(-1)?.date ?? '') && !program.some((day) => day.date === date)

/** The line that belongs to a day, in its notification and in the app. */
export function lineFor(program: ProgramDay[], date: string): Line {
  const kind = isRest(program, date) ? 'rest' : program.find((day) => day.date === date)?.effort === 3 ? 'big' : 'any'
  return lineAt(kind, linePosition(program, date, kind))
}

/** The body is either a line or what the session is, never both. */
export function notificationText(program: ProgramDay[], date: string, lines: boolean): { title: string; body: string } {
  const day = program.find((candidate) => candidate.date === date)
  const what = (day?.goal.trim() || day?.minimum.trim()) || `At least ${settings.minimumMinutes} minutes, and make it hard.`
  return {
    title: day ? `${day.session} · ${EFFORT_LABELS[day.effort]}` : isRest(program, date) ? 'Rest day' : 'Time to train',
    body: lines ? asText(lineFor(program, date)) : what,
  }
}

/**
 * One short notification for each chosen day whose time has not passed yet, in phone local time. On a day
 * without a session there is one too, because there is something to do every day.
 */
export function planNotifications(program: ProgramDay[], { time, mode, restDays, lines, days }: NotificationChoices, now: Date): PlannedNotification[] {
  if (!isTime(time)) throw new Error(`Invalid notification time: "${time}"`)
  const today = localDate(now)
  return Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index))
    .map((date) => ({
      id: dayId(date),
      ...notificationText(program, date, lines),
      // No time zone, so this is read as local time.
      at: new Date(`${date}T${time}:00`),
      hasSession: program.some((day) => day.date === date),
    }))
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
