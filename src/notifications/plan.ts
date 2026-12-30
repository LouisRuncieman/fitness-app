import { EFFORT_LABELS, localDate, type ProgramDay } from '../program/program'

export interface PlannedNotification {
  id: number
  title: string
  body: string
  at: Date
}

/** The program date as a number, e.g. 20270101, so rescheduling a day replaces it. */
const dayId = (date: string) => Number(date.replace(/-/g, ''))


/** One notification for each program day whose time has not passed yet, in phone local time. */
export function planNotifications(program: ProgramDay[], time: string, now: Date): PlannedNotification[] {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Invalid notification time: "${time}"`)
  return program
    .map((day) => ({
      id: dayId(day.date),
      title: `${day.session} · ${EFFORT_LABELS[day.effort]}`,
      body: `Minimum: ${day.minimum}\nGoal: ${day.goal}`,
      // No time zone, so this is read as local time.
      at: new Date(`${day.date}T${time}:00`),
    }))
    .filter(({ at }) => at > now)
}

/**
 * Pending program notifications to cancel: finished or removed days. Today's is left alone
 * once its time has passed, because Android may still be about to deliver it late.
 */
export function findLeftovers(pendingIds: number[], planned: PlannedNotification[], program: ProgramDay[], now: Date) {
  const today = localDate(now)
  const keep = new Set(planned.map(({ id }) => id))
  if (program.some(({ date }) => date === today)) keep.add(dayId(today))
  return pendingIds.filter((id) => isDayId(id) && !keep.has(id))
}

const isDayId = (id: number) => id >= 20_000_101 && id <= 99_991_231
