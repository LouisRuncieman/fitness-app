import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { ref } from 'vue'

/** Everything is kept exactly as typed, weights included. */
const EMPTY = {
  goals: '',
  squatKg: '',
  benchPressKg: '',
  deadliftKg: '',
  overheadPressKg: '',
  run5km: '',
  run10km: '',
  equipment: '',
  injuries: '',
  coaches: '',
  other: '',
}
export type ProfileField = keyof typeof EMPTY
/** May also hold fields this version does not know, which are written back untouched. */
export type Profile = Record<ProfileField, string>

/** Undefined if damaged. */
export function decodeProfile(text: string): Profile | undefined {
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
    const profile = { ...EMPTY, ...value }
    const fields = Object.keys(EMPTY) as ProfileField[]
    return fields.every((field) => typeof profile[field] === 'string') ? profile : undefined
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

// Private app storage: kept across updates, deleted if the app is uninstalled.
const FILE = { directory: Directory.Data, encoding: Encoding.UTF8, path: 'profile.json' }
// Written after the file itself, so a write cut short can only damage one of them.
const BACKUP = { ...FILE, path: 'profile-backup.json' }

// Kept here rather than in the screen, so leaving the page never loses text whose write failed.
export const profile = ref<Profile>({ ...EMPTY })
export const loaded = ref(false)
export const saved = ref(false)
export const loadError = ref('')
export const saveError = ref('')
/** Name of the copy made of a damaged file. */
export const damagedCopy = ref('')

const describe = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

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

let writes: Promise<unknown> = Promise.resolve()
let latest = 0

/** Android may close the app at any moment, so every edit is stored, in the order made. */
export async function editProfile(field: ProfileField, text: string): Promise<void> {
  // Until the stored profile has been read, a write would replace it.
  if (!loaded.value) return
  profile.value = { ...profile.value, [field]: text }
  saved.value = false
  const edit = ++latest
  try {
    await write(JSON.stringify(profile.value))
    if (edit !== latest) return
    saved.value = true
    saveError.value = ''
  } catch (cause) {
    if (edit === latest) saveError.value = `Not saved. It will be tried again when you next type. ${describe(cause)}`
  }
}

/** Puts a profile from a backup in the place of this one. */
export async function replaceProfile(next: Profile): Promise<void> {
  await loadProfile()
  if (!loaded.value) throw new Error(loadError.value)
  await write(JSON.stringify(next))
  profile.value = next
}

function write(data: string): Promise<void> {
  const write = writes.then(async () => {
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
  writes = write.catch(() => undefined)
  return write
}

/** Undefined only if the file does not exist yet. Any other problem must be shown, not hidden. */
async function readText(file: typeof FILE): Promise<string | undefined> {
  try {
    const { data } = await Filesystem.readFile(file)
    return typeof data === 'string' ? data : await data.text()
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string }
    // The browser version has no error codes.
    const missing = Capacitor.isNativePlatform() ? code === 'OS-PLUG-FILE-0008' : message === 'File does not exist.'
    if (missing) return undefined
    throw error
  }
}
