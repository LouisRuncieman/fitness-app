import { bodyCards } from '../body/measures'
import type { LogContents } from '../log/log'
import type { Category } from '../navigation'
import { addDays, formatDate, type ProgramDay, type TrainingType } from '../program/program'
import { loads, loadStatus, mean, minutesIn, minutesText, settled, weekOf, weeksFrom, type TrainedDay } from './days'
import { liftNames, liftsIn, maxByDay } from './lifts'
import { recordsIn } from './records'
import { runDaysIn, runsIn, summaryOf } from './runs'
import { hoursText, recoveryOn, wholeNights } from '../recovery/usual'
import { formatDuration } from '../watch/workout'

/** The same for every card, so the bars can be compared. */
export const WEEKS = 8

/** One kind of numbers in short, for the Analytics overview and the widgets. */
export interface Card {
  page: Category
  title: string
  value: string
  lines: string[]
  /** For each week, from 0 to 1, and what they are. */
  bars: number[]
  barsLabel?: string
  type?: TrainingType
}

export function overview(log: LogContents, all: TrainedDay[], schedule: ProgramDay[], today: string): Card[] {
  const weeks = weeksFrom(addDays(weekOf(today), (1 - WEEKS) * 7), today)
  const since = addDays(today, -27)
  const bars = <T extends { date: string }>(list: T[], amount: (items: T[]) => number) => {
    const values = weeks.map(({ from, to }) => amount(list.filter(({ date }) => date >= from && date <= to)))
    const most = Math.max(...values)
    return most > 0 ? values.map((value) => value / most) : []
  }
  const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)

  const training = ((): Card => {
    const status = loadStatus(loads(settled(all, today)))
    const text = { more: 'More load than usual', less: 'Less load than usual', usual: 'Usual load' }
    return {
      page: 'training',
      title: 'Training',
      value: minutesText(minutesIn(all.filter(({ date }) => date >= weekOf(today)))),
      lines: ['this week', ...(status ? [text[status]] : [])],
      bars: bars(all, minutesIn),
      barsLabel: 'Minutes',
    }
  })()
  const running = ((): Card => {
    const runs = runsIn(log.entries, runDaysIn(schedule)).filter(({ date }) => date <= today)
    const lately = summaryOf(runs.filter(({ date }) => date >= since))
    return {
      page: 'running',
      title: 'Running',
      value: lately ? `${lately.km.toFixed(1)} km` : '–',
      lines: lately ? ['last 4 weeks', `${formatDuration(lately.pace)}/km${lately.heartRate ? `, ${Math.round(lately.heartRate)} bpm` : ''} on average`] : ['No runs in the last 4 weeks'],
      bars: bars(runs, (list) => total(list.map(({ km }) => km))),
      barsLabel: 'Distance',
      type: 'running',
    }
  })()
  const strength = ((): Card => {
    const lifts = liftsIn(log.entries).filter(({ date }) => date <= today)
    const lately = lifts.filter(({ date }) => date >= since)
    const top = liftNames(lately.filter(({ max }) => max))[0]
    const best = top && maxByDay(lately.filter(({ key }) => key === top.key)).sort((a, b) => b.max! - a.max!)[0]
    return {
      page: 'strength',
      title: 'Strength',
      value: best ? `${Math.round(best.max!)} kg` : '–',
      lines: best ? [`${top!.name}, estimated max`, `${total(lately.map(({ sets }) => sets))} sets in 4 weeks`] : ['No weights in the last 4 weeks'],
      bars: bars(lifts, (list) => total(list.map(({ sets }) => sets))),
      barsLabel: 'Sets',
      type: 'powerlifting',
    }
  })()
  const recovery = ((): Card => {
    const nights = [...wholeNights(log.nights)].filter(([date]) => date <= today)
    const lately = mean(nights.filter(([date]) => date > addDays(today, -7)).map(([, { asleep }]) => asleep))
    const pulse = recoveryOn(log.nights, today)?.pulse
    return {
      page: 'recovery',
      title: 'Recovery',
      value: lately === undefined ? '–' : hoursText(lately),
      lines: lately === undefined ? ['No sleep in the last week'] : ['of sleep a night, last 7 days', ...(pulse ? [`Resting heart rate ${Math.round(pulse.value)} bpm`] : [])],
      bars: bars(nights.map(([date, { asleep }]) => ({ date, asleep })), (list) => mean(list.map(({ asleep }) => asleep)) ?? 0),
      barsLabel: 'Sleep',
    }
  })()
  /** Left out if nothing is measured. */
  const body = bodyCards(log.body, today)
    .slice(0, 1)
    .map(({ title, value, text, more }): Card => ({ page: 'body', title: 'Body', value, lines: [`${title}, ${text}`, ...(more ? [more] : [])], bars: [] }))
  /** The latest one says more than the biggest. */
  const records = ((): Card => {
    const { lifts, runs } = recordsIn(log.entries, all, runDaysIn(schedule))
    const latest = [...runs, ...lifts].filter(({ date }) => date).sort((a, b) => b.date!.localeCompare(a.date!))[0]
    return {
      page: 'records',
      title: 'Personal bests',
      value: latest?.text ?? '–',
      lines: latest ? [`${latest.label}, ${formatDate(latest.date!, today)}`] : ['Your longest days and streaks'],
      bars: [],
    }
  })()
  return [training, running, strength, recovery, ...body, records]
}
