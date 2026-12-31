import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { formatCsv } from '../csv'
import { EXERCISE_FIELDS, formatExercise } from './exercise'
import type { DayRecord, LogEntry } from './log'
import { readLog } from './storage'

const COLUMNS = ['id', 'date', 'logged_at', 'raw_text'] as const

/** The day's plan next to each entry, so what was done can be compared with what was asked. */
function prescribed(record: DayRecord | undefined): string {
  const day = record?.day
  return day ? [`${day.session}: ${day.goal}`, ...day.exercises.map(formatExercise)].join('; ') : ''
}

export const logToCsv = (entries: LogEntry[], plans: ReadonlyMap<string, DayRecord> = new Map()) =>
  formatCsv([
    [...COLUMNS, 'exercise', ...EXERCISE_FIELDS.slice(1), 'original_text', 'prescribed'],
    ...entries.map((entry) => [
      ...COLUMNS.map((column) => entry[column]),
      ...EXERCISE_FIELDS.map((field) => entry.exercise?.[field] ?? ''),
      entry.original_text ?? '',
      prescribed(plans.get(entry.date)),
    ]),
  ])

export interface ExportResult {
  exported: number
  /** Damaged log lines, which cannot be included. */
  unreadable: number
}

/** Opens the Android share sheet with the whole log as a CSV file. */
export async function exportLog(today: string): Promise<ExportResult> {
  const { entries, plans, unreadable } = await readLog()
  if (entries.length === 0) return { exported: 0, unreadable }

  await shareCsv(`workout-log-${today}.csv`, logToCsv(entries, plans), 'Export workout log')
  return { exported: entries.length, unreadable }
}

/** Opens the share sheet with a copy, so what is stored stays untouched. */
export async function shareCsv(path: string, data: string, dialogTitle: string): Promise<void> {
  const { uri } = await Filesystem.writeFile({ path, directory: Directory.Cache, encoding: Encoding.UTF8, data })
  try {
    await Share.share({ files: [uri], dialogTitle })
  } catch (error) {
    // Android also reports this after some successful shares, so it is not worth showing.
    if (!(error instanceof Error && error.message === 'Share canceled')) throw error
  }
}
