import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { shareFile } from '../log/export'
import { decodeLog, encodeEntries, encodePlanDrop, encodePlans } from '../log/log'
import { addToLog, keepPlans, logFile } from '../log/storage'
import { decodeProfile, loaded, loadError, loadProfile, profile, replaceProfile } from '../profile/profile'
import { localDate } from '../program/program'
import { program, programError, programFile, readsAsProgram, replaceProgram } from '../program/current'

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

async function createBackup(): Promise<Backup> {
  await loadProfile()
  // A backup without the profile would look complete.
  if (!loaded.value) throw new Error(loadError.value)
  return {
    app: 'quarter',
    version: 1,
    savedAt: new Date().toISOString(),
    log: await logFile(),
    profile: JSON.stringify(profile.value),
    program: await programFile(),
    settings: readSettings(),
  }
}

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
  if (Number.isNaN(Date.parse(savedAt)) || !decodeProfile(profile) || !readsAsProgram(program)) throw new Error('This backup is damaged.')
  const known = Object.entries(settings ?? {}).filter(([key, value]) => SETTINGS.includes(key) && typeof value === 'string')
  return { app: 'quarter', version: 1, savedAt, log, profile, program, settings: Object.fromEntries(known) }
}

/**
 * What to add to the log on this phone. Nothing in it is ever taken away or changed back.
 * On a new phone, the app may already have logged workouts from the watch and taken plans from the
 * built-in program. The backup knows those days better, so there everything in it counts.
 */
export function mergeLog(current: string, backup: string): string {
  const here = decodeLog(current)
  const there = decodeLog(backup)
  const isNew = here.entries.every(({ watch, exercise }) => watch && !exercise) && ![...here.plans.values()].some(({ edited }) => edited)
  if (isNew) {
    const unknown = [...here.plans.keys()].filter((date) => !there.plans.has(date))
    return unknown.map(encodePlanDrop).join('') + (backup === '' ? '' : `\n${backup}`)
  }
  const known = new Map(here.entries.map((entry) => [entry.id, entry]))
  const entries = there.entries.filter((entry) => {
    const same = known.get(entry.id)
    // A workout from the watch that only has its notes in the backup.
    if (same) return !!same.watch && !same.exercise && !!entry.exercise
    // Seen but not there any more: it was deleted here.
    return !here.seenIds.has(entry.id)
  })
  return encodeEntries(entries) + encodePlans([...there.plans].filter(([date]) => !here.plans.has(date)))
}

const BEFORE = { directory: Directory.Data, encoding: Encoding.UTF8, path: 'before-restore.json' }

/** Restores a backup. Reload the app afterwards, so every page shows it. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const before = await createBackup().catch(() => undefined)
  // The profile, program and settings are replaced, so keep the ones that were here.
  if (before) await Filesystem.writeFile({ ...BEFORE, data: JSON.stringify(before) })
  // The plans of past days, before their program goes.
  if (!programError.value) await keepPlans(program.value, localDate(new Date()))
  await addToLog((current) => mergeLog(current, backup.log))
  await replaceProfile(decodeProfile(backup.profile)!)
  await replaceProgram(backup.program)
  for (const [key, value] of Object.entries(backup.settings)) localStorage.setItem(key, value)
}

/** What was here before the last restore. */
export async function readBefore(): Promise<Backup | undefined> {
  try {
    const { data } = await Filesystem.readFile(BEFORE)
    return parseBackup(typeof data === 'string' ? data : await data.text())
  } catch {
    // There was no restore, or there is nothing to go back to.
    return undefined
  }
}
