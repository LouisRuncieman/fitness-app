import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { formatCsv } from '../csv'
import { EXERCISE_FIELDS } from './exercise'
import type { LogEntry } from './log'
import { readLog } from './storage'

const COLUMNS = ['id', 'date', 'logged_at', 'raw_text'] as const

export const logToCsv = (entries: LogEntry[]) =>
  formatCsv([
    [...COLUMNS, 'exercise', ...EXERCISE_FIELDS.slice(1), 'original_text'],
    ...entries.map((entry) => [
      ...COLUMNS.map((column) => entry[column]),
      ...EXERCISE_FIELDS.map((field) => entry.exercise?.[field] ?? ''),
      entry.original_text ?? '',
    ]),
  ])

export interface ExportResult {
  exported: number
  /** Damaged log lines, which cannot be included. */
  unreadable: number
}

/** Opens the Android share sheet with the whole log as a CSV file. */
export async function exportLog(today: string): Promise<ExportResult> {
  const { entries, unreadable } = await readLog()
  if (entries.length === 0) return { exported: 0, unreadable }

  // A copy for sharing only. The log itself is untouched.
  const { uri } = await Filesystem.writeFile({
    path: `workout-log-${today}.csv`,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    data: logToCsv(entries),
  })
  try {
    await Share.share({ files: [uri], dialogTitle: 'Export workout log' })
  } catch (error) {
    // Android also reports this after some successful shares, so it is not worth showing.
    if (!(error instanceof Error && error.message === 'Share canceled')) throw error
  }
  return { exported: entries.length, unreadable }
}
