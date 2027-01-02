import { Filesystem } from '@capacitor/filesystem'
import { inStorage, readText } from '../files'
import { forgetLog, keepPlans, LOG, logFile } from '../log/storage'
import { decodeProfile, profileFile } from '../profile/profile'
import { bundledFrom, isUntouched, loadProgram, program, programError, programFile, programToRestore } from '../program/current'
import { addDays, localDate } from '../program/program'
import { shareFile } from '../share'
import { addLater, inUseSince, mergeLog } from './merge'

/** One file with everything that would be lost with the phone. */
export interface Backup {
  app: 'quarter'
  /** 2 if a part is missing, which versions before 0.0.86 cannot restore. They then ask for an update. */
  version: 1 | 2
  savedAt: string
  /** The files as they are, so nothing is lost on the way. */
  log: string
  /** Null if it was damaged. A restore then keeps the phone's own. */
  profile: string | null
  program: string | null
  /** From localStorage: the choices, not what was half typed. */
  settings: Record<string, string>
}

const SETTINGS = ['mode', 'notifications', 'sources', 'library', 'aiLevel']
const MADE = 'last-backup'

export function readSettings(): Record<string, string> {
  const found: Record<string, string> = {}
  for (const key of SETTINGS) {
    const value = localStorage.getItem(key)
    if (value !== null) found[key] = value
  }
  return found
}

/** The log matters most, so a problem with another file must not stop it from being saved. */
const orNull = (file: Promise<string>) => file.catch(() => null)

async function createBackup(): Promise<Backup> {
  const log = await logFile()
  const profile = await orNull(profileFile())
  const program = await orNull(programFile())
  return { app: 'quarter', version: profile === null || program === null ? 2 : 1, savedAt: new Date().toISOString(), log, profile, program, settings: readSettings() }
}

/** What could not be read, and so is not in the file. */
export const missingFrom = ({ profile, program }: Backup): string[] => [...(profile === null ? ['profile'] : []), ...(program === null ? ['program'] : [])]

/** `isSent` is whether Android says it was sent somewhere. It cannot always tell. */
export async function shareBackup(): Promise<{ isSent: boolean; missing: string[] }> {
  const today = localDate(new Date())
  const backup = await createBackup()
  const missing = missingFrom(backup)
  const isSent = await shareFile(`quarter-backup-${today}.json`, JSON.stringify(backup), 'Save backup')
  if (isSent && missing.length === 0) localStorage.setItem(MADE, today)
  return { isSent, missing }
}

export const lastBackup = () => localStorage.getItem(MADE)

/** Throws with the reason if this is not a backup that can be restored whole. */
export function parseBackup(text: string): Backup {
  let value: Partial<Backup> | null
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, '')) as Partial<Backup> | null
  } catch {
    throw new Error('This is not a Quarter backup, or it is damaged.')
  }
  if (value?.app !== 'quarter') throw new Error('This is not a Quarter backup.')
  if (value.version !== 1 && value.version !== 2) throw new Error('This backup is from a newer version of Quarter. Update the app first.')
  const { log, savedAt, settings } = value
  let { profile, program } = value
  // One that made itself copied the files as they were. One the app cannot read is left out, and the rest restores.
  if ((value as { auto?: boolean }).auto) {
    if (typeof profile === 'string' && !decodeProfile(profile)) profile = null
    if (typeof program === 'string' && !programToRestore(program, '')) program = null
  }
  const isFile = (file: unknown): file is string | null => typeof file === 'string' || file === null
  if (typeof log !== 'string' || !isFile(profile) || !isFile(program) || typeof savedAt !== 'string') {
    throw new Error('This backup is damaged.')
  }
  if (Number.isNaN(Date.parse(savedAt)) || (profile !== null && !decodeProfile(profile)) || (program !== null && !programToRestore(program, ''))) throw new Error('This backup is damaged.')
  const known = Object.entries(settings ?? {}).filter(([key, value]) => SETTINGS.includes(key) && typeof value === 'string')
  return { app: 'quarter', version: 1, savedAt, log, profile, program, settings: Object.fromEntries(known) }
}

/*
 * A restore is first written down whole, and only done when the app next starts, before anything else
 * is read. If that is interrupted, the next start does it again from the same file.
 */

type Texts = Record<string, string | null>
interface Before {
  savedAt: string
  files: Texts
  settings: Texts
  /** Not put back by an undo, but never thrown away. */
  log: string
  /** What the restore put in their place. */
  next: { files: Texts; settings: Texts }
}
interface Restore {
  log: { before: string; after: string }
  files: Texts
  settings: Texts
  before: Before
}

const RESTORE = inStorage('restore.json')
/** For changing the plan: always whole before the first one is written over. */
const RESTORE_NEXT = inStorage('restore-next.json')
const BEFORE = inStorage('before-restore.json')
const FILES = ['profile.json', 'profile-backup.json', 'program.json', 'program-backup.json']

async function readFiles(): Promise<Texts> {
  const found: Texts = {}
  for (const path of FILES) found[path] = (await readText(inStorage(path))) ?? null
  return found
}

const allSettings = (settings: Texts): Texts => Object.fromEntries(SETTINGS.map((key) => [key, settings[key] ?? null]))

async function writeDown(files: Texts, settings: Texts, merge: (log: string) => string, isUndo = false) {
  const log = await logFile()
  // Raw, so that even a damaged file can be put back.
  const now = { files: await readFiles(), settings: allSettings(readSettings()) }
  const next = { files, settings }
  const earlier = await readBefore()
  // Nothing was changed since the last restore, so there is still the same to go back to.
  const isUnchanged = !isUndo && earlier && JSON.stringify(earlier.next) === JSON.stringify(now)
  const before: Before = isUnchanged ? { ...earlier, next } : { savedAt: new Date().toISOString(), ...now, log, next }
  const restore: Restore = { log: { before: log, after: merge(log) }, files, settings, before }
  try {
    await Filesystem.writeFile({ ...RESTORE, data: JSON.stringify(restore) })
  } catch (cause) {
    await Filesystem.deleteFile(RESTORE).catch(() => undefined)
    throw cause
  }
}

/** For the file and for the copy beside it. */
const twice = (name: 'profile' | 'program', data: string): Texts => ({ [`${name}.json`]: data, [`${name}-backup.json`]: data })

/** The plans of past days belong in the log before their program goes. */
async function keepPast(today: string) {
  await loadProgram().catch(() => undefined)
  if (!programError.value) await keepPlans(program.value, today)
}

/** Reload the app afterwards, which does it. If this fails, nothing has changed. */
export async function startRestore(backup: Backup): Promise<void> {
  const today = localDate(new Date())
  await keepPast(today)
  // On a new phone, the program that came with the app was only followed once something was logged.
  const isGiven = isUntouched()
  const planned = isGiven ? (inUseSince(await logFile()) ?? addDays(today, 1)) : ''
  const next = backup.program === null ? null : programToRestore(backup.program, isGiven ? '' : today)
  if (next === undefined) throw new Error('The program in the backup is damaged.')
  const files = { ...(await readFiles()), ...(backup.profile !== null && twice('profile', backup.profile)), ...(next !== null && twice('program', next)) }
  // A backup from before there was a library says nothing about it.
  const library = backup.settings.library ?? readSettings().library
  await writeDown(files, allSettings({ ...backup.settings, ...(library !== undefined && { library }) }), (log) => mergeLog(log, backup.log, planned))
}

export async function readBefore(): Promise<Before | undefined> {
  try {
    return JSON.parse((await readText(BEFORE)) ?? '') as Before
  } catch {
    // There was no restore, or there is nothing to go back to.
    return undefined
  }
}

/** Puts the profile, program and settings back. The log keeps everything. Reload the app afterwards. */
export async function startUndo({ files, settings }: Before): Promise<void> {
  const today = localDate(new Date())
  await keepPast(today)
  const old = files['program.json']
  const next = old === null || old === undefined ? bundledFrom(today) : (programToRestore(old, today) ?? old)
  await writeDown({ ...files, 'program.json': next }, settings, (log) => log, true)
}

function decodeRestore(text: string): Restore | undefined {
  try {
    return JSON.parse(text) as Restore
  } catch {
    return undefined
  }
}

/** Call before anything is read. True if there was a restore to do, and then everything must be read afresh. */
export async function finishRestore(): Promise<boolean> {
  const text = await readText(RESTORE)
  if (text === undefined) return false
  const restore = decodeRestore(text) ?? decodeRestore((await readText(RESTORE_NEXT)) ?? '')
  if (!restore) {
    // It was cut short while it was written down, so nothing was done yet.
    await Filesystem.deleteFile(RESTORE)
    return false
  }
  const { before, log, files, settings } = restore
  await Filesystem.writeFile({ ...BEFORE, data: JSON.stringify(before) })
  const current = (await readText(LOG)) ?? ''
  let { after } = log
  // A write cut short leaves the start of the new log, perhaps with half a character.
  const isCutShort = after.startsWith(current.replace(/\uFFFD+$/, ''))
  const isDone = current.startsWith(after)
  if (!isDone && !isCutShort && current.startsWith(log.before) && current !== log.before) {
    // Something was logged since. It goes in the plan first, so it cannot be lost either.
    after = addLater(after, current.slice(log.before.length))
    const data = JSON.stringify({ ...restore, log: { before: current, after } })
    await Filesystem.writeFile({ ...RESTORE_NEXT, data })
    await Filesystem.writeFile({ ...RESTORE, data })
  }
  if (!isDone) await Filesystem.writeFile({ ...LOG, data: after })
  forgetLog()
  for (const [path, data] of Object.entries(files)) await write(path, data)
  for (const [key, value] of Object.entries(settings)) {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  }
  // In this order, so the second one is never taken for a new restore.
  await write(RESTORE_NEXT.path, null)
  await Filesystem.deleteFile(RESTORE)
  return true
}

async function write(path: string, data: string | null) {
  const file = inStorage(path)
  if (data !== null) await Filesystem.writeFile({ ...file, data })
  else if ((await readText(file)) !== undefined) await Filesystem.deleteFile(file)
}
