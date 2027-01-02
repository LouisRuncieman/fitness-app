import { hasBest } from '../log/library'
import type { LogEntry } from '../log/log'
import { formatDuration } from '../watch/workout'
import { minutesIn, streaks, toWeeks, type TrainedDay } from './days'
import { liftNames, liftsIn } from './lifts'
import { runsIn } from './runs'

export interface Record {
  label: string
  text: string
  /** Undefined if it was not on one day. */
  date?: string
}

/** The first one with the highest score, so equalling a record does not move its date. */
function best<T>(list: T[], score: (item: T) => number): T | undefined {
  return list.reduce<T | undefined>((top, item) => (top === undefined || score(item) > score(top) ? item : top), undefined)
}

const number = (value: number) => String(Math.round(value * 10) / 10)

export function recordsIn(entries: LogEntry[], days: TrainedDay[], runDays: ReadonlySet<string>): { lifts: Record[]; runs: Record[]; time: Record[] } {
  // A wrong clock can leave entries from the future.
  const past = entries.filter(({ date }) => date <= (days.at(-1)?.date ?? ''))
  const all = liftsIn(past).filter(({ name }) => hasBest(name)).sort((a, b) => a.date.localeCompare(b.date))
  const lifts = liftNames(all).map(({ key, name }): Record => {
    const top = best(all.filter((lift) => lift.key === key), ({ weight, reps }) => weight + reps / 1000)!
    return { label: name, text: `${number(top.weight)} kg × ${top.reps}`, date: top.date }
  })

  const runs: Record[] = []
  const list = runsIn(past, runDays)
  const longest = best(list, ({ km }) => km)
  if (longest) runs.push({ label: 'Longest run', text: `${longest.km.toFixed(2)} km`, date: longest.date })
  for (const [label, km] of [
    ['Fastest run', 0],
    ['Fastest over 5 km', 5],
    ['Fastest over 10 km', 10],
  ] as const) {
    const top = best(list.filter((run) => run.km >= km), ({ pace }) => -pace)
    if (top) runs.push({ label, text: `${formatDuration(top.pace)}/km`, date: top.date })
  }

  const time: Record[] = []
  const day = best(days, ({ minutes }) => minutes)
  if (day && day.minutes > 0) {
    time.push({ label: 'Longest day', text: `${Math.round(day.minutes)} min`, date: day.date })
    const week = best(toWeeks(days), (period) => minutesIn(period.days))!
    time.push({ label: 'Biggest week', text: `${Math.round(minutesIn(week.days))} min`, date: week.from })
    time.push({ label: 'Longest streak', text: `${streaks(days).best} ${streaks(days).best === 1 ? 'day' : 'days'}` })
  }
  return { lifts, runs, time }
}
