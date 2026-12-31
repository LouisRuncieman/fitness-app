import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { formatCsv } from '../csv'
import { EXERCISE_FIELDS, formatExercise } from './exercise'
import type { ProgramDay } from '../program/program'
import type { DayRecord, LogEntry } from './log'
import { readLog } from './storage'

const COLUMNS = ['id', 'date', 'logged_at', 'raw_text'] as const

/** The day's plan next to each entry, so what was done can be compared with what was asked. */
function planText(day: ProgramDay | null | undefined): string {
  return day ? [`${day.session}: ${day.goal}`, ...day.exercises.map(formatExercise)].join('; ') : ''
}

export const logToCsv = (entries: LogEntry[], plans: ReadonlyMap<string, DayRecord> = new Map(), efforts: ReadonlyMap<string, number> = new Map()) =>
  formatCsv([
    [...COLUMNS, 'exercise', ...EXERCISE_FIELDS.slice(1), 'original_text', 'prescribed', 'changed_plan', 'session_rpe'],
    ...entries.map((entry) => [
      ...COLUMNS.map((column) => entry[column]),
      ...EXERCISE_FIELDS.map((field) => entry.exercise?.[field] ?? ''),
      entry.original_text ?? '',
      planText(plans.get(entry.date)?.day),
      planText(plans.get(entry.date)?.edited),
      String(efforts.get(entry.date) ?? ''),
    ]),
  ])

export interface ExportResult {
  exported: number
  /** Damaged log lines, which cannot be included. */
  unreadable: number
}

/** Opens the Android share sheet with the whole log as a CSV file. */
export async function exportLog(today: string): Promise<ExportResult> {
  const { entries, plans, efforts, unreadable } = await readLog()
  if (entries.length === 0) return { exported: 0, unreadable }

  await shareFile(`workout-log-${today}.csv`, logToCsv(entries, plans, efforts), 'Export workout log')
  return { exported: entries.length, unreadable }
}

/** Opens the share sheet with a copy, so what is stored stays untouched. False if Android says it was cancelled. */
export async function shareFile(path: string, data: string, dialogTitle: string): Promise<boolean> {
  const { uri } = await Filesystem.writeFile({ path, directory: Directory.Cache, encoding: Encoding.UTF8, data })
  try {
    await Share.share({ files: [uri], dialogTitle })
    return true
  } catch (error) {
    // Android also reports this after some successful shares, so it is not worth showing.
    if (!(error instanceof Error && error.message === 'Share canceled')) throw error
    return false
  }
}
