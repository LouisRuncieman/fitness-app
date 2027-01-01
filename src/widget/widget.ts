import { Capacitor, registerPlugin } from '@capacitor/core'
import { isWhole, type LogContents, type LogEntry } from '../log/log'
import type { Category } from '../navigation'
import { choices } from '../notifications/choices'
import { lineFor } from '../notifications/plan'
import { addDays, EFFORT_LABELS, typeName, type ProgramDay, type TrainingType } from '../program/program'
import { streaks, trainedDays } from '../progress/days'
import { latestVo2Max } from '../progress/vo2'
import { overview } from '../progress/overview'
import settings from '../settings.json'
import { counts, dayActivity, family } from '../watch/activity'
import { dayProgress, summaryStats, summaryTitle } from '../watch/workout'

/** What the home screen widget knows. TrainingWidget.java reads it, so change both together. */
export interface WidgetData {
  minimumMinutes: number
  /** From yesterday to the end of the program, because the app may not be opened for days. */
  days: { date: string; title: string; type: TrainingType; label: string }[]
  /** Yesterday and today. The widget finds them by date, so today's becomes yesterday's by itself. */
  logs: WidgetLog[]
  numbers: WidgetNumbers
  /** The line of each day from today, for the card in full. Empty if lines are off. */
  quotes: { date: string; text: string; by?: string }[]
}

/** As far ahead as the app may well be left unopened. */
const QUOTE_DAYS = 60

function quotesOf(program: ProgramDay[], today: string): WidgetData['quotes'] {
  if (!choices.value.lines || program.length === 0) return []
  return Array.from({ length: QUOTE_DAYS }, (_, i) => {
    const date = addDays(today, i)
    const { text, by } = lineFor(program, date)
    return { date, text: text.replace('--', ' '), ...(by && { by }) }
  })
}

/** For the widgets with numbers. StatWidgets.java reads it. */
export interface WidgetNumbers {
  /** The day they are from. The widgets say so when it is no longer today. */
  date: string
  /** Days in a row. Tomorrow it is still right if today is done. */
  streak: number
  isDone: boolean
  /** The last seven days, today last. */
  week: { date: string; done: boolean; minutes: number; type?: TrainingType }[]
  /** Last night, such as "6:40". */
  sleep?: string
  /** Body Battery, and when the watch said so, such as "18:05". */
  battery?: { value: number; at: string }
  /** Of last night, from 1 to 100. */
  sleepScore?: number
  /** Today, so far. */
  steps?: number
  /** The latest of the last 60 days. */
  vo2Max?: number
  cards: { page: Category; title: string; value: string; line: string; bars: number[] }[]
}

interface WidgetLog {
  date: string
  /** 0 to 1. */
  done: number
  minutes?: number
  /** Of what was done, or else of the plan. Left out if there is neither. */
  type?: TrainingType
  /** What was done, for a finished day. */
  title: string
  stats: { label: string; value: string; unit?: string }[]
  /** Used when there are no numbers of a whole workout. */
  lines: string[]
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A day at a glance. Home shows the same as the widget. */
export function dayLog(program: ProgramDay[], entries: LogEntry[], day: string): WidgetLog {
  const logged = entries.filter(({ date }) => date === day)
  const { done, minutes } = dayProgress(logged, settings.minimumMinutes)
  const plan = program.find(({ date }) => date === day)
  // Of several workouts, the longest one is the one to show.
  const seconds = (entry: LogEntry) => entry.watch?.seconds ?? 0
  const whole = logged.filter(isWhole).sort((a, b) => seconds(b) - seconds(a))[0]
  const main = dayActivity(plan, logged, true).main
  const kind = whole?.watch && counts[whole.watch.kind]
  // Garmin calls most gym sessions "Strength", so the day keeps the colour of its plan unless it was something else.
  const type = kind && (!plan || family(kind) !== family(plan)) ? kind.type : main?.type
  return {
    date: day,
    done,
    ...(minutes !== undefined && { minutes }),
    ...(type && { type }),
    title: whole ? summaryTitle(whole, counts) : (main?.label ?? 'Workout'),
    stats: whole ? summaryStats(whole).filter(({ value }) => value) : [],
    lines: logged.filter((entry) => !isWhole(entry)).map(({ raw_text }) => raw_text),
  }
}

function numbersOf(program: ProgramDay[], log: LogContents, today: string): WidgetNumbers {
  const all = trainedDays(log.entries, program, today, settings.minimumMinutes, log.efforts)
  const asleep = log.nights.get(today)?.asleep
  const { batteryNow, batteryAt, sleepScore, steps } = log.body.get(today) ?? {}
  const vo2Max = latestVo2Max(log.body, today)?.value
  return {
    date: today,
    streak: streaks(all).current,
    isDone: all.at(-1)!.done,
    week: all.slice(-7).map(({ date, done, minutes }) => {
      const { type } = dayLog(program, log.entries, date)
      return { date, done, minutes, ...(type && { type }) }
    }),
    ...(asleep !== undefined && { sleep: `${Math.floor(Math.round(asleep) / 60)}:${String(Math.round(asleep) % 60).padStart(2, '0')}` }),
    ...(batteryNow !== undefined && batteryAt && { battery: { value: batteryNow, at: new Date(batteryAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) } }),
    ...(sleepScore !== undefined && { sleepScore }),
    ...(steps !== undefined && { steps }),
    ...(vo2Max !== undefined && { vo2Max }),
    // "2 h 5" instead of "2 h 5 min", which does not fit.
    cards: overview(log, all, program, today).map(({ page, title, value, lines, bars }) => ({ page, title, value: value.replace(/( h \d+) min$/, '$1'), line: lines[0]!, bars: bars.map((share) => Math.round(share * 100) / 100) })),
  }
}

export function widgetData(program: ProgramDay[], log: LogContents, today: string): WidgetData {
  const { entries } = log
  const yesterday = addDays(today, -1)
  return {
    minimumMinutes: settings.minimumMinutes,
    days: program
      .filter(({ date }) => date >= yesterday)
      .map(({ date, session, type, effort, goal }) => ({
        date,
        title: session,
        type,
        label: `${capitalise(typeName(type))} · ${EFFORT_LABELS[effort]}`,
        ...(goal && { goal }),
      })),
    logs: [yesterday, today].map((day) => dayLog(program, entries, day)),
    numbers: numbersOf(program, log, today),
    quotes: quotesOf(program, today),
  }
}

const TrainingWidget = registerPlugin<{ update(options: { data: string }): Promise<void> }>('TrainingWidget')

/** The app works without its widget, so a failure is not worth an error on screen. */
export async function updateWidget(data: WidgetData): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await TrainingWidget.update({ data: JSON.stringify(data) }).catch(() => undefined)
}
