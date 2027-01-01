import { Filesystem } from '@capacitor/filesystem'
import { ref } from 'vue'
import { describe } from '../describe'
import { inStorage, readText } from '../files'
import { isProgramDay, type ProgramDay } from '../program/program'
import { createQueue } from '../queue'
import { isGoal, type Goal } from './goals'

/** Everything is kept exactly as typed, weights included. */
const EMPTY = {
  goals: '',
  bodyweightKg: '',
  squatKg: '',
  benchPressKg: '',
  deadliftKg: '',
  overheadPressKg: '',
  run5km: '',
  run10km: '',
  maxHeartRate: '',
  equipment: '',
  injuries: '',
  coaches: '',
  other: '',
}
export type ProfileField = keyof typeof EMPTY
/** May also hold fields this version does not know, which are written back untouched. */
export type Profile = Record<ProfileField, string> & {
  targets?: Goal[]
  sessions?: ProgramDay[]
  /** When each best was typed, ISO 8601, so that only what is logged later replaces it. */
  bestsAt?: Partial<Record<ProfileField, string>>
  /** Typed bests of the other lifts, by exercise key. */
  bests?: Record<string, { kg: string; at: string }>
}

/** Undefined if damaged. */
export function decodeProfile(text: string): Profile | undefined {
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
    const profile = { ...EMPTY, ...value }
    const fields = Object.keys(EMPTY) as ProfileField[]
    const targets = (profile as Profile).targets ?? []
    const sessions = (profile as Profile).sessions ?? []
    const isWhole = Array.isArray(sessions) && sessions.every(isProgramDay) && Array.isArray(targets) && targets.every(isGoal) && fields.every((field) => typeof profile[field] === 'string')
    return isWhole ? profile : undefined
  } catch {
    return undefined
  }
}

/** Undefined if it is not a weight. A comma works as the decimal point. */
export function parseKg(text: string): number | undefined {
  const typed = text.trim().replace(',', '.')
  const kg = /^(\d+\.?\d*|\.\d+)$/.test(typed) ? Number(typed) : 0
  return kg > 0 ? kg : undefined
}

/** Undefined if it cannot be a maximum heart rate. */
export function parseBpm(text: string): number | undefined {
  const bpm = /^\d+$/.test(text.trim()) ? Number(text) : 0
  return bpm >= 100 && bpm <= 230 ? bpm : undefined
}

const FILE = inStorage('profile.json')
// Written after the file itself, so a write cut short can only damage one of them.
const BACKUP = inStorage('profile-backup.json')

// Kept here rather than in the screen, so leaving the page never loses text whose write failed.
export const profile = ref<Profile>({ ...EMPTY })
export const loaded = ref(false)
export const saved = ref(false)
export const loadError = ref('')
export const saveError = ref('')
/** Name of the copy made of a damaged file. */
export const damagedCopy = ref('')

let mustCopy = false
let loading: Promise<void> | undefined

/** Reads the file once. Can be called again if that failed. */
export function loadProfile(): Promise<void> {
  loading ??= load().finally(() => {
    if (!loaded.value) loading = undefined
  })
  return loading
}

async function load() {
  try {
    const text = await readText(FILE)
    const stored = text === undefined ? { ...EMPTY } : (decodeProfile(text) ?? decodeProfile((await readText(BACKUP)) ?? ''))
    if (stored) profile.value = stored
    else {
      mustCopy = true
      damagedCopy.value = `profile-damaged-${Date.now()}.json`
    }
    loadError.value = ''
    loaded.value = true
  } catch (cause) {
    loadError.value = `Your profile could not be read. ${describe(cause)}`
  }
}

/** The profile for a backup. */
export async function profileFile(): Promise<string> {
  await loadProfile()
  if (!loaded.value) throw new Error(loadError.value)
  // It would look complete.
  if (mustCopy) throw new Error('Your profile is damaged. Fill in something on the Profile page first.')
  return JSON.stringify(profile.value)
}

const inTurn = createQueue()
let latest = 0

/** Android may close the app at any moment, so every edit is stored, in the order made. */
export async function editProfile<Field extends keyof Profile>(field: Field, value: Profile[Field]): Promise<void> {
  // Until the stored profile has been read, a write would replace it.
  if (!loaded.value) return
  profile.value = { ...profile.value, [field]: value }
  saved.value = false
  const edit = ++latest
  try {
    await write(JSON.stringify(profile.value))
    if (edit !== latest) return
    saved.value = true
    saveError.value = ''
  } catch (cause) {
    if (edit === latest) saveError.value = `Not saved. It will be tried again when you next change something. ${describe(cause)}`
  }
}

const write = (data: string): Promise<void> =>
  inTurn(async () => {
    if (mustCopy) {
      await Filesystem.copy({
        from: FILE.path,
        to: damagedCopy.value,
        directory: FILE.directory,
        toDirectory: FILE.directory,
      })
      // Only now, and only once: copying again after a failed write could replace the good copy.
      mustCopy = false
    }
    await Filesystem.writeFile({ ...FILE, data })
    await Filesystem.writeFile({ ...BACKUP, data })
  })
