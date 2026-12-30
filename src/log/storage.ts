import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { decodeDraft, encodeDraft, type Draft } from './draft'
import { decodeLog, encodeDeletion, encodeEntries, type LogContents, type LogEntry } from './log'

// Private app storage: kept across updates, deleted if the app is uninstalled.
const LOCATION = { directory: Directory.Data, encoding: Encoding.UTF8 }
const LOG = { ...LOCATION, path: 'log.jsonl' }
const DRAFT = { ...LOCATION, path: 'draft.json' }

export async function readLog(): Promise<LogContents> {
  return decodeLog((await readText(LOG)) ?? '')
}

export async function addEntries(entries: LogEntry[]): Promise<void> {
  await Filesystem.appendFile({ ...LOG, data: encodeEntries(entries) })
}

export async function deleteEntry(id: string): Promise<void> {
  await Filesystem.appendFile({ ...LOG, data: encodeDeletion(id) })
}

export async function readDraft(): Promise<Draft | undefined> {
  const text = await readText(DRAFT)
  return text === undefined ? undefined : decodeDraft(text)
}

let draftWrites: Promise<unknown> = Promise.resolve()

/** Writes in the order called, so an older draft never replaces a newer one. */
export function writeDraft(draft: Draft): Promise<void> {
  const write = draftWrites.then(async () => {
    await Filesystem.writeFile({ ...DRAFT, data: encodeDraft(draft) })
  })
  draftWrites = write.catch(() => undefined)
  return write
}

/** Undefined only if the file does not exist yet. Any other problem must be shown, not hidden. */
async function readText(file: typeof LOG): Promise<string | undefined> {
  try {
    const { data } = await Filesystem.readFile(file)
    return typeof data === 'string' ? data : await data.text()
  } catch (error) {
    if (isMissingFile(error)) return undefined
    throw error
  }
}

function isMissingFile(error: unknown): boolean {
  const { code, message } = error as { code?: string; message?: string }
  // The browser version has no error codes.
  return Capacitor.isNativePlatform() ? code === 'OS-PLUG-FILE-0008' : message === 'File does not exist.'
}
