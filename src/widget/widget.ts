import { Capacitor, registerPlugin } from '@capacitor/core'
import { isWhole, type LogEntry } from '../log/log'
import { addDays, EFFORT_LABELS, type ProgramDay, type TrainingType } from '../program/program'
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

function dayLog(program: ProgramDay[], entries: LogEntry[], day: string): WidgetLog {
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

export function widgetData(program: ProgramDay[], entries: LogEntry[], today: string): WidgetData {
  const yesterday = addDays(today, -1)
  return {
    minimumMinutes: settings.minimumMinutes,
    days: program
      .filter(({ date }) => date >= yesterday)
      .map(({ date, session, type, effort }) => ({
        date,
        title: session,
        type,
        label: `${capitalise(type)} · ${EFFORT_LABELS[effort]}`,
      })),
    logs: [yesterday, today].map((day) => dayLog(program, entries, day)),
  }
}

const TrainingWidget = registerPlugin<{ update(options: { data: string }): Promise<void> }>('TrainingWidget')

/** The app works without its widget, so a failure is not worth an error on screen. */
export async function updateWidget(data: WidgetData): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await TrainingWidget.update({ data: JSON.stringify(data) }).catch(() => undefined)
}
