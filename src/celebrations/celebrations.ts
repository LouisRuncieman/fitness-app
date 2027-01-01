import { byDate, type LogEntry } from '../log/log'
import type { CheckedGoal, Goal } from '../profile/goals'
import { LOOKS, titleOf, type Target } from '../profile/targets'
import { addDays, type TrainingType } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'

export interface Celebration {
  /** The same for the same length of the same streak, whatever is filled in before it later. */
  id: string
  /** A run of days, back after one missed day, or back after a rough patch. */
  kind: 'streak' | 'again' | 'back' | 'goal' | 'best'
  days: number
  /** What the days add up to, such as "a week", or the title of the goal. */
  name?: string
  /** The kind of training a goal is about, for its colour and pattern. */
  type?: TrainingType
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

/** Later than this it is old news, such as after a restore. */
const GOAL_DAYS = 7

/** With what it asks for, so raising a goal that was reached can be celebrated again. */
const idOf = ({ id, title }: Goal) => `goal-${id}-${title}`

/** A goal that the log shows was reached. One the user ticked off is no surprise. */
export function goalDue(goals: CheckedGoal[], today: string, seen: readonly string[]): Celebration | undefined {
  const found = goals.find(({ goal, progress: { reachedOn } }) => !goal.isDone && reachedOn !== undefined && reachedOn > addDays(today, -GOAL_DAYS) && !seen.includes(idOf(goal)))
  return found && { id: idOf(found.goal), kind: 'goal', days: 0, name: found.goal.title, ...(found.target && { type: LOOKS[found.target.kind] }), big: true }
}

/** A new all-time best, set today. */
export function bestDue(bests: { id: string; name: string }[], seen: readonly string[]): Celebration | undefined {
  const found = bests.find(({ id }) => !seen.includes(id))
  return found && { id: found.id, kind: 'best', days: 0, name: found.name, type: 'powerlifting', big: true }
}

/** One of each kind, for the Debug page. */
export const examples: { label: string; celebration: Celebration }[] = [
  ...streaks.map(({ days, name }, index) => ({
    label: `${days} days in a row`,
    celebration: { id: '', kind: 'streak' as const, days, name, big: index > 0 },
  })),
  { label: 'New best', celebration: { id: '', kind: 'best', days: 0, name: 'Deadlift 200 kg', type: 'powerlifting', big: true } },
  { label: 'Back after one missed day', celebration: { id: '', kind: 'again', days: again.days, big: false } },
  { label: 'Back after a rough patch', celebration: { id: '', kind: 'back', days: back.days, big: true } },
  ...([{ kind: 'lift', name: 'Deadlift', kg: 200 }, { kind: 'run', km: 5, seconds: 1500 }, { kind: 'reps', name: 'Pull-ups', reps: 20 }] satisfies Target[]).map((target) => ({
    label: `Goal: ${titleOf(target)}`,
    celebration: { id: '', kind: 'goal' as const, days: 0, name: titleOf(target), type: LOOKS[target.kind], big: true },
  })),
]
