import { addDays, EFFORT_LABELS, localDate, type ProgramDay } from '../program/program'
import settings from '../settings.json'
import { asText, lineAt, type Line, type LineKind } from './lines'
import { isTime, type NotificationChoices } from './choices'

export interface PlannedNotification {
  id: number
  title: string
  body: string
  at: Date
  /** The page a tap opens, if not today's. */
  extra?: { view: 'program' }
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

/** A few empty days between sessions are rest. A longer gap is time with no program. */
function isRest(program: ProgramDay[], date: string): boolean {
  const before = program.filter((day) => day.date < date).at(-1)
  const after = program.find((day) => day.date > date)
  return !!before && !!after && !program.some((day) => day.date === date) && after.date <= addDays(before.date, 4)
}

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

/** So a reminder does not take the place of its day's notification. */
const REMINDER = 100_000_000

const REMINDERS: [number, string, string][] = [
  [-7, 'Your program ends in a week', 'Come and make the next one.'],
  [-1, 'Your program ends tomorrow', 'Come and make the next one.'],
  [1, 'No program from today', 'Come and make one. Your saved sessions are there meanwhile.'],
]

/** Asks for the next program, a week and a day before the last day, and on the first day without one. */
export function planReminders(lastDay: string | undefined, { time }: NotificationChoices, now: Date): PlannedNotification[] {
  if (!lastDay) return []
  return REMINDERS.map(([offset, title, body]) => {
    const date = addDays(lastDay, offset)
    return { id: REMINDER + dayId(date), title, body, at: new Date(`${date}T${time}:00`), extra: { view: 'program' as const } }
  }).filter(({ at }) => at > now)
}

/**
 * Pending notifications to cancel: finished days and days no longer chosen. Today's can be kept
 * once its time has passed, because Android may still be about to deliver it late.
 */
export function findLeftovers(pendingIds: number[], planned: PlannedNotification[], now: Date, keepToday: boolean) {
  const keep = new Set(planned.map(({ id }) => id))
  if (keepToday) for (const id of [0, REMINDER]) keep.add(id + dayId(localDate(now)))
  return pendingIds.filter((id) => (isDayId(id) || isDayId(id - REMINDER)) && !keep.has(id))
}

const isDayId = (id: number) => id >= 20_000_101 && id <= 99_991_231
