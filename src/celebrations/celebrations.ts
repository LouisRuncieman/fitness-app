import { byDate, type LogEntry } from '../log/log'
import { addDays } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'

export interface Celebration {
  /** The same for the same length of the same streak, whatever is filled in before it later. */
  id: string
  /** A run of days, back after one missed day, or back after a rough patch. */
  kind: 'streak' | 'again' | 'back'
  days: number
  /** What the days add up to, such as "a week". */
  name?: string
  big: boolean
}

const { streaks, again, back } = settings.celebrations

/** What the streak that ends on this day has reached on exactly this day. */
export function celebrationOn(entries: LogEntry[], date: string): Celebration | undefined {
  const byDay = byDate(entries)
  const isDone = (day: string) => dayProgress(byDay.get(day) ?? [], settings.minimumMinutes).done === 1
  let days = 0
  while (isDone(addDays(date, -days))) days++
  if (days === 0) return undefined

  const start = addDays(date, 1 - days)
  const first = [...byDay.keys()].sort()[0]!
  let missed = 0
  for (let i = 1; i <= back.within; i++) {
    const day = addDays(start, -i)
    // Nothing was missed before there was a log.
    if (day >= first && !isDone(day)) missed++
  }

  const isRough = missed >= back.missed
  if (isRough && days === back.days) return { id: `${days}-${start}`, kind: 'back', days, big: true }
  if (!isRough && missed > 0 && days === again.days) return { id: `${days}-${start}`, kind: 'again', days, big: false }
  const streak = streaks.find((item) => item.days === days)
  return streak && { id: `${days}-${start}`, kind: 'streak', days, name: streak.name, big: streak !== streaks[0] }
}

/** Today's, or yesterday's if the watch was late. */
export const celebrationDue = (entries: LogEntry[], today: string, seen: readonly string[]): Celebration | undefined =>
  [today, addDays(today, -1)].flatMap((date) => celebrationOn(entries, date) ?? []).find(({ id }) => !seen.includes(id))

/** One of each kind, for the Debug page. */
export const examples: { label: string; celebration: Celebration }[] = [
  ...streaks.map(({ days, name }, index) => ({
    label: `${days} days in a row`,
    celebration: { id: '', kind: 'streak' as const, days, name, big: index > 0 },
  })),
  { label: 'Back after one missed day', celebration: { id: '', kind: 'again', days: again.days, big: false } },
  { label: 'Back after a rough patch', celebration: { id: '', kind: 'back', days: back.days, big: true } },
]
