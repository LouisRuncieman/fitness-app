import { Capacitor, registerPlugin } from '@capacitor/core'
import type { LogEntry } from '../log/log'
import { EFFORT_LABELS, type ProgramDay, type TrainingType } from '../program/program'
import settings from '../settings.json'
import { counts, dayActivity } from '../watch/activity'
import { dayProgress, summaryStats, summaryTitle } from '../watch/workout'

/** What the home screen widget knows. TrainingWidget.java reads it, so change both together. */
export interface WidgetData {
  minimumMinutes: number
  /** From today to the end of the program, because the app may not be opened for days. */
  days: { date: string; title: string; type: TrainingType; label: string; goal: string; minimum: string }[]
  /** The widget ignores this once the date has passed. */
  today: {
    date: string
    /** 0 to 1. */
    done: number
    minutes?: number
    /** What was done, for a finished day. */
    title: string
    stats: { label: string; value: string; unit?: string }[]
    /** Used when there are no numbers of a whole workout. */
    lines: string[]
  }
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function widgetData(program: ProgramDay[], entries: LogEntry[], today: string): WidgetData {
  const logged = entries.filter(({ date }) => date === today)
  const { done, minutes } = dayProgress(logged, settings.minimumMinutes)
  const plan = program.find(({ date }) => date === today)
  // Of several workouts, the longest one is the one to show.
  const seconds = (entry: LogEntry) => entry.watch?.seconds ?? 0
  const whole = logged.filter(({ watch, summary }) => watch || summary).sort((a, b) => seconds(b) - seconds(a))[0]
  return {
    minimumMinutes: settings.minimumMinutes,
    days: program
      .filter(({ date }) => date >= today)
      .map(({ date, session, type, effort, goal, minimum }) => ({
        date,
        title: session,
        type,
        label: `${capitalise(type)} · ${EFFORT_LABELS[effort]}`,
        goal: capitalise(goal),
        minimum: capitalise(minimum),
      })),
    today: {
      date: today,
      done,
      ...(minutes !== undefined && { minutes }),
      title: whole ? summaryTitle(whole, counts) : (dayActivity(plan, logged, true).main?.label ?? 'Workout'),
      stats: whole ? summaryStats(whole).filter(({ value }) => value) : [],
      lines: logged.filter(({ watch, summary }) => !watch && !summary).map(({ raw_text }) => raw_text),
    },
  }
}

const TrainingWidget = registerPlugin<{ update(options: { data: string }): Promise<void> }>('TrainingWidget')

/** The app works without its widget, so a failure is not worth an error on screen. */
export async function updateWidget(data: WidgetData): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await TrainingWidget.update({ data: JSON.stringify(data) }).catch(() => undefined)
}
