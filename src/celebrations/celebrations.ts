import { programProgress } from '../log/history'
import { byDate, type LogEntry } from '../log/log'
import type { CheckedGoal, Goal } from '../profile/goals'
import { LOOKS, titleOf, type Target } from '../profile/targets'
import { addDays, type ProgramDay, type TrainingType } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'

export interface Celebration {
  /** The same for the same length of the same streak, whatever is filled in before it later. */
  id: string
  /** Days of the whole program, days of at least the minimum, back after one missed day, or after a rough patch. */
  kind: 'program' | 'streak' | 'again' | 'back' | 'goal' | 'best'
  days: number
  /** What the days add up to, such as "a week", or the title of the goal. */
  name?: string
  /** The kind of training a goal is about, for its colour and pattern. */
  type?: TrainingType
  big: boolean
}

const { program, streaks, again, back } = settings.celebrations

/** What the days of the whole program in a row that end on this day have reached on exactly this day. */
export function programCelebrationOn(entries: LogEntry[], schedule: ProgramDay[], date: string): Celebration | undefined {
  const byDay = byDate(entries)
  const plans = new Map(schedule.map((day) => [day.date, day]))
  const isFull = (day: string) => plans.has(day) && programProgress(plans.get(day)!, byDay.get(day) ?? []).done
  let days = 0
  while (isFull(addDays(date, -days))) days++
  const streak = program.find((item) => item.days === days)
  return streak && { id: `program-${days}-${addDays(date, 1 - days)}`, kind: 'program', days, name: streak.name, big: true }
}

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
  // Keeping at it gets a well done, without the fuss kept for the whole program.
  return streak && { id: `${days}-${start}`, kind: 'streak', days, name: streak.name, big: false }
}

/**
 * Today's, or yesterday's if the watch was late. The whole program comes first, and a day that has its
 * celebration for that gets none for the minimum as well.
 */
export function celebrationDue(entries: LogEntry[], today: string, seen: readonly string[], schedule: ProgramDay[] = []): Celebration | undefined {
  const dates = [today, addDays(today, -1)]
  const full = dates.map((date) => programCelebrationOn(entries, schedule, date))
  // Back after a rough patch is a big one of its own, so it is not lost behind the program's.
  const least = dates.flatMap((date, index) => {
    const found = celebrationOn(entries, date)
    return found && (!full[index] || found.kind === 'back') ? [found] : []
  })
  return [...full.flatMap((item) => item ?? []), ...least].find(({ id }) => !seen.includes(id))
}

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
  // An exercise's heaviest and its most in a set are one cheer a day.
  const cheer = (id: string) => id.replace(' in a set-', '-')
  const found = bests.find(({ id }) => !seen.includes(cheer(id)))
  return found && { id: cheer(found.id), kind: 'best', days: 0, name: found.name, type: 'powerlifting', big: true }
}

/** One of each kind, for the Debug page. */
export const examples: { label: string; celebration: Celebration }[] = [
  ...program.map(({ days, name }) => ({
    label: `${days} days of the whole program`,
    celebration: { id: '', kind: 'program' as const, days, name, big: true },
  })),
  ...streaks.map(({ days, name }) => ({
    label: `${days} days in a row`,
    celebration: { id: '', kind: 'streak' as const, days, name, big: false },
  })),
  { label: 'New best', celebration: { id: '', kind: 'best', days: 0, name: 'Deadlift 200 kg', type: 'powerlifting', big: true } },
  { label: 'Back after one missed day', celebration: { id: '', kind: 'again', days: again.days, big: false } },
  { label: 'Back after a rough patch', celebration: { id: '', kind: 'back', days: back.days, big: true } },
  ...([{ kind: 'lift', name: 'Deadlift', kg: 200 }, { kind: 'run', km: 5, seconds: 1500 }, { kind: 'reps', name: 'Pull-ups', reps: 20 }] satisfies Target[]).map((target) => ({
    label: `Goal: ${titleOf(target)}`,
    celebration: { id: '', kind: 'goal' as const, days: 0, name: titleOf(target), type: LOOKS[target.kind], big: true },
  })),
]
