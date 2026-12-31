import { Filesystem } from '@capacitor/filesystem'
import { inStorage, isMissingFile, readText } from '../files'
import { shareFile } from '../log/export'
import { decodeLog, encodeDeletion, encodeEntries, encodePlanDrop, encodePlans } from '../log/log'
import { keepPlans, logFile } from '../log/storage'
import { decodeProfile, profileFile } from '../profile/profile'
import { bundledFrom, isUntouched, loadProgram, program, programError, programFile, programToRestore, source, type Source } from '../program/current'
import { localDate } from '../program/program'

/** One file with everything that would be lost with the phone. */
export interface Backup {
  app: 'quarter'
  version: 1
  savedAt: string
  /** The files as they are, so nothing is lost on the way. */
  log: string
  profile: string
  program: string
  /** From localStorage: the choices, not what was half typed. */
  settings: Record<string, string>
}

const SETTINGS = ['mode', 'notifications']
const MADE = 'last-backup'

function readSettings(): Record<string, string> {
  const found: Record<string, string> = {}
  for (const key of SETTINGS) {
    const value = localStorage.getItem(key)
    if (value !== null) found[key] = value
  }
  return found
}

const createBackup = async (): Promise<Backup> => ({
  app: 'quarter',
  version: 1,
  savedAt: new Date().toISOString(),
  log: await logFile(),
  profile: await profileFile(),
  program: await programFile(),
  settings: readSettings(),
})

export async function shareBackup(): Promise<void> {
  const today = localDate(new Date())
  await shareFile(`quarter-backup-${today}.json`, JSON.stringify(await createBackup()), 'Save backup')
  localStorage.setItem(MADE, today)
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
  if (value.version !== 1) throw new Error('This backup is from a newer version of Quarter. Update the app first.')
  const { log, profile, program, savedAt, settings } = value
  if (typeof log !== 'string' || typeof profile !== 'string' || typeof program !== 'string' || typeof savedAt !== 'string') {
    throw new Error('This backup is damaged.')
  }
  if (Number.isNaN(Date.parse(savedAt)) || !decodeProfile(profile) || !programToRestore(program, '')) throw new Error('This backup is damaged.')
  const known = Object.entries(settings ?? {}).filter(([key, value]) => SETTINGS.includes(key) && typeof value === 'string')
  return { app: 'quarter', version: 1, savedAt, log, profile, program, settings: Object.fromEntries(known) }
}

/**
 * The log here after what is in the backup. Later lines win, so nothing done on this phone is lost,
 * and what was deleted here stays deleted. With `isFresh`, the plans here only came from the built-in
 * program, so the backup knows better.
 */
export function mergeLog(current: string, backup: string, isFresh: boolean): string {
  const here = decodeLog(current)
  const there = decodeLog(backup)
  const lines = new Set(current.split('\n'))
  const older = backup.split('\n').filter((line) => line.trim() !== '' && !lines.has(line))
  let extra = ''
  // The watch's workouts may have come in again before the restore, without what was added to them.
  for (const entry of here.entries.filter(({ watch, exercise }) => watch && !exercise)) {
    const same = there.entries.find(({ id }) => id === entry.id)
    if (same?.exercise) extra += encodeEntries([{ ...entry, exercise: same.exercise }])
    else if (!same && there.seenIds.has(entry.id)) extra += encodeDeletion(entry.id)
  }
  for (const [date, { edited }] of isFresh ? here.plans : []) {
    const record = there.plans.get(date)
    if (!edited) extra += record ? encodePlans([[date, record]]) : encodePlanDrop(date)
  }
  return [...older, current].join('\n') + extra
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
}
interface Restore {
  log: { before: string; after: string }
  files: Texts
  settings: Texts
  /** Missing if there is nothing new to go back to. */
  before?: Before
}

const RESTORE = inStorage('restore.json')
const BEFORE = inStorage('before-restore.json')
const FILES = ['profile.json', 'profile-backup.json', 'program.json', 'program-backup.json']

async function readFiles(): Promise<Texts> {
  const found: Texts = {}
  for (const path of FILES) found[path] = (await readText(inStorage(path))) ?? null
  return found
}

const allSettings = (settings: Texts): Texts => Object.fromEntries(SETTINGS.map((key) => [key, settings[key] ?? null]))

async function writeDown(files: Texts, settings: Texts, merge: (log: string) => string) {
  // Raw, so that even a damaged file can be put back.
  const before: Before = { savedAt: new Date().toISOString(), files: await readFiles(), settings: allSettings(readSettings()) }
  const isSame = JSON.stringify([files, settings]) === JSON.stringify([before.files, before.settings])
  const log = await logFile()
  const restore: Restore = { log: { before: log, after: merge(log) }, files, settings, ...(!isSame && { before }) }
  try {
    await Filesystem.writeFile({ ...RESTORE, data: JSON.stringify(restore) })
  } catch (cause) {
    await Filesystem.deleteFile(RESTORE).catch(() => undefined)
    throw cause
  }
}

const twice = (profile: string | null, program: string | null): Texts => ({
  'profile.json': profile,
  'profile-backup.json': profile,
  'program.json': program,
  'program-backup.json': program,
})

/** The plans of past days belong in the log before their program goes. */
async function keepPast(today: string) {
  await loadProgram().catch(() => undefined)
  if (!programError.value) await keepPlans(program.value, today)
}

/** Reload the app afterwards, which does it. If this fails, nothing has changed. */
export async function startRestore(backup: Backup): Promise<void> {
  const today = localDate(new Date())
  await keepPast(today)
  const isFresh = isUntouched() && (JSON.parse(backup.program) as { current: Source }).current.csv !== source.value.csv
  const next = programToRestore(backup.program, isFresh ? '' : today)
  if (!next) throw new Error('The program in the backup is damaged.')
  await writeDown(twice(backup.profile, next), allSettings(backup.settings), (log) => mergeLog(log, backup.log, isFresh))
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
  await writeDown({ ...files, 'program.json': next }, settings, (log) => log)
}

/** Call before anything is read. True if there was a restore to do, and then everything must be read afresh. */
export async function finishRestore(): Promise<boolean> {
  const text = await readText(RESTORE)
  if (text === undefined) return false
  let restore: Restore
  try {
    restore = JSON.parse(text) as Restore
  } catch {
    // It was cut short while it was written down, so nothing was done yet.
    await Filesystem.deleteFile(RESTORE)
    return false
  }
  const { before, log, files, settings } = restore
  if (before) await Filesystem.writeFile({ ...BEFORE, data: JSON.stringify(before) })
  const current = (await readText(inStorage('log.jsonl'))) ?? ''
  let { after } = log
  // A write cut short leaves the start of the new log, perhaps with half a character.
  const isCutShort = after.startsWith(current.replace(/\uFFFD+$/, ''))
  const isDone = current.startsWith(after)
  if (!isDone && !isCutShort && current.startsWith(log.before) && current !== log.before) {
    // Something was logged since. It goes in the plan first, so it cannot be lost either.
    after += current.slice(log.before.length)
    await Filesystem.writeFile({ ...RESTORE, data: JSON.stringify({ ...restore, log: { before: current, after } }) })
  }
  if (!isDone) await Filesystem.writeFile({ ...inStorage('log.jsonl'), data: after })
  for (const [path, data] of Object.entries(files)) await write(path, data)
  for (const [key, value] of Object.entries(settings)) {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  }
  await Filesystem.deleteFile(RESTORE)
  return true
}

async function write(path: string, data: string | null) {
  if (data !== null) await Filesystem.writeFile({ ...inStorage(path), data })
  else
    await Filesystem.deleteFile(inStorage(path)).catch((cause) => {
      if (!isMissingFile(cause)) throw cause
    })
}
