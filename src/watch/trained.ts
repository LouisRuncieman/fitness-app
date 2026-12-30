import type { LogEntry } from '../log/log'
import { addDays } from '../program/program'
import { dayProgress } from './workout'

export type DayState = 'done' | 'part' | 'none' | 'later' | 'outside'
const WEEKS = 5

/** Whole weeks, Monday first, up to this one. Today counts against the total only once it is done. */
export function trainedDays(entries: LogEntry[], first: string, today: string, minimumMinutes: number) {
  const byDay = new Map<string, LogEntry[]>()
  for (const entry of entries) byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry])
  const start = [first, today, ...byDay.keys()].sort()[0]!
  const isDone = (date: string) => dayProgress(byDay.get(date) ?? [], minimumMinutes).done === 1
  const stateOf = (date: string): DayState => {
    if (date < start) return 'outside'
    if (date > today) return 'later'
    if (isDone(date)) return 'done'
    return byDay.has(date) ? 'part' : 'none'
  }

  let done = 0
  let total = 0
  for (let date = start; date <= today; date = addDays(date, 1)) {
    if (isDone(date)) done++
    if (date < today || isDone(date)) total++
  }

  const weekday = (new Date(`${today}T12:00:00`).getDay() + 6) % 7
  const monday = addDays(today, -weekday)
  const days = Array.from({ length: WEEKS * 7 }, (_, index) => addDays(monday, index - (WEEKS - 1) * 7))
  // Weeks from before the start would be empty rows.
  const from = days.findIndex((_, index) => index % 7 === 6 && days[index]! >= start) - 6
  return { done, total, days: days.slice(from).map((date) => ({ date, state: stateOf(date) })) }
}
