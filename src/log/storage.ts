import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { decodeDraft, decodeEditor, encodeDraft, type Draft, type Editor } from './draft'
import type { ProgramDay } from '../program/program'
import { decodeLog, encodeDeletion, encodeEntries, encodePlanDrop, encodePlans, plansToDrop, plansToKeep, type DayRecord, type LogContents, type LogEntry } from './log'

// Private app storage: kept across updates, deleted if the app is uninstalled.
const LOCATION = { directory: Directory.Data, encoding: Encoding.UTF8 }
const LOG = { ...LOCATION, path: 'log.jsonl' }
// Two copies, written in turn: a write cut short can only damage one of them.
const DRAFTS = [0, 1].map((slot) => ({ ...LOCATION, path: `draft-${slot}.json` }))

export async function readLog(): Promise<LogContents> {
  return decodeLog((await readText(LOG)) ?? '')
}

let logWrites: Promise<unknown> = Promise.resolve()

/** One at a time, because a workout from the watch can arrive while something typed is being saved. */
function inTurn<T>(write: () => Promise<T>): Promise<T> {
  const result = logWrites.then(write)
  logWrites = result.catch(() => undefined)
  return result
}

const append = (data: string) => inTurn(() => Filesystem.appendFile({ ...LOG, data }))

export const addEntries = (entries: LogEntry[]) => append(encodeEntries(entries))
export const deleteEntry = (id: string) => append(encodeDeletion(id))

/** Adds entries chosen from what is in the log, with no other write in between. Returns how many. */
export const addChosen = (choose: (contents: LogContents) => LogEntry[]) =>
  inTurn(async () => {
    const entries = choose(await readLog())
    if (entries.length > 0) await Filesystem.appendFile({ ...LOG, data: encodeEntries(entries) })
    return entries.length
  })

/** Changes an entry as it is now, because the watch may have updated it since it was shown. */
export const updateEntry = (id: string, change: (entry: LogEntry) => LogEntry) =>
  addChosen(({ entries }) => entries.filter((entry) => entry.id === id).map(change))

/** Reads the log, after giving it its own copy of the plans it needs by now. */
export const keepPlans = (program: ProgramDay[], today: string): Promise<LogContents> =>
  inTurn(async () => {
    const contents = await readLog()
    const early = plansToDrop(contents, today)
    const missing = plansToKeep(program, contents, today)
    if (early.length + missing.length > 0) {
      await Filesystem.appendFile({ ...LOG, data: early.map(encodePlanDrop).join('') + encodePlans(missing) })
    }
    for (const date of early) contents.plans.delete(date)
    for (const [date, record] of missing) contents.plans.set(date, record)
    return contents
  })

/** The whole log as it is, damaged lines included. */
export const logFile = (): Promise<string> => inTurn(async () => (await readText(LOG)) ?? '')

/** Adds what `choose` makes of the log as it is now. */
export const addToLog = (choose: (text: string) => string): Promise<void> =>
  inTurn(async () => {
    const data = choose((await readText(LOG)) ?? '')
    if (data !== '') await Filesystem.appendFile({ ...LOG, data })
  })

/** Changes the log's copy of a day's plan. Without `edited`, it goes back to what was prescribed. */
export const savePlan = (date: string, prescribed: ProgramDay | undefined, edited?: ProgramDay): Promise<LogContents['plans']> =>
  inTurn(async () => {
    const { plans } = await readLog()
    const kept = plans.get(date)
    const record: DayRecord = { day: kept ? kept.day : (prescribed ?? null), ...(edited && { edited }) }
    await Filesystem.appendFile({ ...LOG, data: encodePlans([[date, record]]) })
    return plans.set(date, record)
  })

let draftVersion = 0

export async function readDraft(): Promise<Draft | undefined> {
  const texts = await Promise.all(DRAFTS.map(readText))
  const copies = texts.flatMap((text) => decodeDraft(text ?? '') ?? [])
  const newest = copies.sort((a, b) => b.version - a.version)[0]
  draftVersion = newest?.version ?? 0
  return newest?.draft
}

let draftWrites: Promise<unknown> = Promise.resolve()

/** Writes in the order called, always over the older copy. Read the draft once before writing. */
export function writeDraft(draft: Draft): Promise<void> {
  const write = draftWrites.then(async () => {
    const version = draftVersion + 1
    await Filesystem.writeFile({ ...DRAFTS[version % 2]!, data: encodeDraft(draft, version) })
    // Only now, so that a failed write is retried over the same copy.
    draftVersion = version
  })
  draftWrites = write.catch(() => undefined)
  return write
}

const EDITOR = { ...LOCATION, path: 'editor.json' }

export const readEditor = async () => decodeEditor((await readText(EDITOR)) ?? '')

let editorWrites: Promise<unknown> = Promise.resolve()

/** Writes in the order called. Without an editor, the stored one is cleared. */
export function writeEditor(editor: Editor | undefined): Promise<void> {
  const write = editorWrites.then(async () => {
    await Filesystem.writeFile({ ...EDITOR, data: JSON.stringify(editor ?? null) })
  })
  editorWrites = write.catch(() => undefined)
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
