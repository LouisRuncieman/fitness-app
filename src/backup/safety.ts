import { Filesystem } from '@capacitor/filesystem'
import { ref } from 'vue'
import { inStorage, readText } from '../files'
import { decodeLog } from '../log/log'
import { LOG } from '../log/storage'
import { decodeProfile } from '../profile/profile'
import { programToRestore } from '../program/current'
import { localDate } from '../program/program'
import { version } from '../update/update'
import { readBefore, readSettings, startRestore } from './backup'

/*
 * A second copy of everything on the phone itself. Installing an update never touches the data, but the
 * new version could. So the copy is made when a new version first starts, before that has written
 * anything, and also on every new day. It is only replaced once everything in it is known to be there still.
 */

const COPY = inStorage('safety-copy.json')
/** For writing the next one, so there is always a whole one. */
const NEXT = inStorage('safety-copy-next.json')

type Part = 'log' | 'profile' | 'program'
interface Copy {
  /** The version that had made the data. */
  version: string
  /** The day it was made. */
  date: string
  /** The moment. */
  madeAt?: string
  log: string
  profile: string | null
  program: string | null
}

/** What is in the copy but no longer in the app. */
export const lost = ref<{ parts: Part[]; copy: Copy }>()

const isCopy = (value: unknown): value is Copy => {
  const { date, log, profile, program } = (value ?? {}) as Record<string, unknown>
  return typeof date === 'string' && typeof log === 'string' && [profile, program].every((file) => file === null || typeof file === 'string')
}
async function readCopy(): Promise<Copy | undefined> {
  for (const file of [COPY, NEXT]) {
    try {
      const copy: unknown = JSON.parse((await readText(file)) ?? '')
      if (isCopy(copy)) return copy
    } catch {
      // Cut short, or there is none. Perhaps the other one is whole.
    }
  }
  return undefined
}

const isUsable = { profile: (text: string) => !!decodeProfile(text), program: (text: string) => !!programToRestore(text, '') }

/** The file, or the app's own second copy of it if that is the good one. Without a good one, the first is given. */
async function readPart(name: 'profile' | 'program'): Promise<string | null> {
  const texts = [await readText(inStorage(`${name}.json`)), await readText(inStorage(`${name}-backup.json`))]
  return texts.find((text) => text !== undefined && isUsable[name](text)) ?? texts[0] ?? null
}

/**
 * The log is only added to, so every line must still be there. Only a restore writes it anew. It can choose the
 * better version of an entry, but it keeps every entry, night and day.
 */
export function isLogWhole(before: string, now: string): boolean {
  if (now.startsWith(before)) return true
  const [old, current] = [before, now].map((text) => new Set(text.split('\n').filter((line) => line.trim() !== ''))) as [Set<string>, Set<string>]
  const keeps = <Value>(a: Iterable<Value>, b: { has(value: Value): boolean }) => [...a].every((value) => b.has(value))
  const isRestored = [...current].some((line) => line.startsWith('{"restored"') && !old.has(line))
  if (!isRestored) return keeps(old, current)
  const [was, is] = [decodeLog(before), decodeLog(now)]
  return keeps(was.seenIds, is.seenIds) && keeps(was.nights.keys(), is.nights) && keeps(was.body.keys(), is.body)
}

async function read(date: string): Promise<Copy> {
  return { version, date, madeAt: new Date().toISOString(), log: (await readText(LOG)) ?? '', profile: await readPart('profile'), program: await readPart('program') }
}

/** `removed` is what the last restore or undo took away on purpose. */
const compare = (copy: Copy, now: Copy, removed: Part[]): Part[] => [
  ...(isLogWhole(copy.log, now.log) ? [] : ['log' as const]),
  ...(['profile', 'program'] as const).filter((name) => !removed.includes(name) && copy[name] !== null && isUsable[name](copy[name]) && !(now[name] !== null && isUsable[name](now[name]))),
]

async function write(copy: Copy) {
  const data = JSON.stringify(copy)
  await Filesystem.writeFile({ ...NEXT, data })
  if ((await readText(NEXT)) !== data) throw new Error('The copy was not written whole.')
  await Filesystem.writeFile({ ...COPY, data })
  await Filesystem.deleteFile(NEXT)
}

/** Call before anything is written. Nothing here may keep the app from starting. */
export async function keepSafe(): Promise<void> {
  try {
    const copy = await readCopy()
    const today = localDate(new Date())
    if (copy?.version === version && copy.date === today) return
    const now = await read(today)
    const restore = await readBefore()
    // An older one was already done when the copy was made.
    const next = restore && restore.savedAt > (copy?.madeAt ?? copy?.date ?? '') ? restore.next.files : undefined
    const removed = (['profile', 'program'] as const).filter((name) => next?.[`${name}.json`] === null && now[name] === null)
    const parts = copy ? compare(copy, now, removed) : []
    if (copy && parts.length > 0) lost.value = { parts, copy }
    // A new phone has nothing to keep yet.
    else if (now.log || now.profile !== null || now.program !== null) await write(now)
  } catch {
    // Such as a full phone. The next start tries again.
  }
}

/** Puts back only what is gone. Reload the app afterwards. */
export async function putBack(): Promise<void> {
  const { parts, copy } = lost.value!
  const part = (name: 'profile' | 'program') => (parts.includes(name) ? copy[name] : null)
  await startRestore({ app: 'quarter', version: 2, savedAt: new Date().toISOString(), log: copy.log, profile: part('profile'), program: part('program'), settings: readSettings() })
}

/** Goes on with what is there now, and makes that the new copy. */
export async function letGo(): Promise<void> {
  await write(await read(localDate(new Date())))
  lost.value = undefined
}
