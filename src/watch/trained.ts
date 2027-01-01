import { byDate, type LogEntry } from '../log/log'
import { addDays } from '../program/program'
import { dayProgress } from './workout'

export type DayState = 'done' | 'part' | 'none' | 'later' | 'outside'

/**
 * One month as whole weeks, Monday first. Days before the first one planned or logged are outside, as are
 * those of the months around it. Today counts against the total only once it is done.
 */
export function trainedMonth(entries: LogEntry[], first: string, today: string, month: string, minimumMinutes: number) {
  const byDay = byDate(entries)
  const start = [first, today, ...byDay.keys()].sort()[0]!
  const isDone = (date: string) => dayProgress(byDay.get(date) ?? [], minimumMinutes).done === 1
  const stateOf = (date: string): DayState => {
    if (date < start || !date.startsWith(month)) return 'outside'
    if (date > today) return 'later'
    if (isDone(date)) return 'done'
    return byDay.has(date) ? 'part' : 'none'
  }

  const one = `${month}-01`
  const weekday = (new Date(`${one}T12:00:00`).getDay() + 6) % 7
  const days: { date: string; state: DayState }[] = []
  for (let date = addDays(one, -weekday); date.slice(0, 7) <= month || days.length % 7 > 0; date = addDays(date, 1)) {
    days.push({ date, state: stateOf(date) })
  }
  const counted = days.filter(({ state, date }) => state === 'done' || ((state === 'part' || state === 'none') && date < today))
  return { start, done: counted.filter(({ state }) => state === 'done').length, total: counted.length, days }
}
