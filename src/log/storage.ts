import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { decodeLog, encodeDeletion, encodeEntries, type LogContents, type LogEntry } from './log'

// Private app storage: kept across updates, deleted if the app is uninstalled.
const FILE = { path: 'log.jsonl', directory: Directory.Data, encoding: Encoding.UTF8 }

export async function readLog(): Promise<LogContents> {
  try {
    const { data } = await Filesystem.readFile(FILE)
    return decodeLog(typeof data === 'string' ? data : await data.text())
  } catch (error) {
    // Only a missing file means an empty log. Anything else must be shown, not hidden.
    if (isMissingFile(error)) return { entries: [], unreadable: 0 }
    throw error
  }
}

export async function addEntries(entries: LogEntry[]): Promise<void> {
  await Filesystem.appendFile({ ...FILE, data: encodeEntries(entries) })
}

export async function deleteEntry(id: string): Promise<void> {
  await Filesystem.appendFile({ ...FILE, data: encodeDeletion(id) })
}

function isMissingFile(error: unknown): boolean {
  const { code, message } = error as { code?: string; message?: string }
  // The browser version has no error codes.
  return Capacitor.isNativePlatform() ? code === 'OS-PLUG-FILE-0008' : message === 'File does not exist.'
}
