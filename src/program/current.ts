import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { computed, ref, shallowRef } from 'vue'
import type { DayRecord } from '../log/log'
import { keepPlans, readLog } from '../log/storage'
import { bundledCsv, program as bundled } from './bundled'
import { isProgramDay, localDate, parseProgram, type ProgramDay } from './program'

/*
 * There are two sources. The program says what is prescribed: it is imported whole, and never edited
 * here. The log keeps its own copy for every day that has passed or has something logged, which can be
 * edited. So a new program only changes the days that are still open.
 */

export interface Source {
  name: string
  csv: string
  /** Days of the program before it, up to the first day of this one. */
  kept?: ProgramDay[]
}
interface Stored {
  current: Source
  previous?: Source
  /** The day it was imported. Its earlier rows are not used: those days belong to the log. */
  from: string
}

const BUNDLED: Source = { name: 'Built-in program', csv: bundledCsv }

/** Empty until it has been read, and if it cannot be. The built-in one must never stand in for a real one. */
export const program = shallowRef<ProgramDay[]>([])
/** Why the program could not be read. */
export const programError = ref('')
export const source = ref<Source>(BUNDLED)
export const previous = ref<Source>()
/** The log's own copies, by date. */
export const dayPlans = shallowRef<ReadonlyMap<string, DayRecord>>(new Map())
/** Until the log's copies have been read, a day must not be changed: its last change may be missing here. */
export const plansLoaded = ref(false)

/** What each day's plan is: the log's copy where there is one, or else the program's. */
export const schedule = computed(() => mergePlans(program.value, dayPlans.value))

export function mergePlans(days: ProgramDay[], records: ReadonlyMap<string, DayRecord>): ProgramDay[] {
  const own = [...records.values()].flatMap(({ day, edited }) => edited ?? day ?? [])
  return [...days.filter(({ date }) => !records.has(date)), ...own].sort((a, b) => a.date.localeCompare(b.date))
}

const FILE = { directory: Directory.Data, encoding: Encoding.UTF8, path: 'program.json' }
// Always whole before the file itself is written, so a write cut short can only damage one of them.
const BACKUP = { ...FILE, path: 'program-backup.json' }

const rowsFrom = ({ csv, kept = [] }: Source, from: string) => {
  if (!kept.every(isProgramDay)) throw new Error('The days before this program are damaged')
  return [...kept, ...parseProgram(csv)].filter(({ date }) => date >= from)
}

function decode(text: string | undefined): { stored: Stored; days: ProgramDay[] } | undefined {
  try {
    const stored = JSON.parse(text ?? '') as Stored
    return { stored, days: rowsFrom(stored.current, stored.from) }
  } catch {
    return undefined
  }
}

function use(stored: Stored, days: ProgramDay[]) {
  program.value = days
  source.value = stored.current
  previous.value = stored.previous
}

let loading: Promise<void> | undefined
/** What is in the file now, for the backup. Undefined if there is no telling. */
let storedText: string | undefined

/** Reads the imported program, once. Rejects if there is one but it cannot be read, and can then be tried again. */
export function loadProgram(): Promise<void> {
  loading ??= load().catch((cause) => {
    loading = undefined
    programError.value = cause instanceof Error ? cause.message : String(cause)
    throw cause
  })
  return loading
}

async function load() {
  storedText = undefined
  let failure: unknown
  const texts: (string | undefined)[] = []
  for (const file of [FILE, BACKUP]) {
    try {
      texts.push(await readText(file))
    } catch (cause) {
      failure ??= cause
    }
  }
  const found = texts.map(decode).find(Boolean)
  if (found) {
    use(found.stored, found.days)
    storedText = JSON.stringify(found.stored)
  } else if (failure) throw failure
  else if (texts.some((text) => text !== undefined)) throw new Error('The imported program is damaged. Import it again on the Program page.')
  else {
    program.value = bundled
    storedText = JSON.stringify({ current: BUNDLED, from: '' } satisfies Stored)
  }
  programError.value = ''
}

/** Replaces the program for the days that are still open. */
export async function changeProgram(next: Source): Promise<void> {
  await loadProgram().catch(() => undefined)
  const isLost = programError.value !== ''
  const from = localDate(new Date())
  const days = rowsFrom(next, from)
  // First, so the old plan of a past day is never lost. If this fails, nothing has changed.
  const { plans } = await (isLost ? readLog() : keepPlans(program.value, from))
  const stored: Stored = { current: next, previous: isLost ? BUNDLED : source.value, from }
  if (storedText !== undefined) await Filesystem.writeFile({ ...BACKUP, data: storedText })
  const data = JSON.stringify(stored)
  await Filesystem.writeFile({ ...FILE, data })
  storedText = data
  programError.value = ''
  loading = Promise.resolve()
  dayPlans.value = plans
  use(stored, days)
  // The program has changed by now, so nothing from here on is a reason to say it failed.
  await Filesystem.writeFile({ ...BACKUP, data }).catch(() => undefined)
  // Something may have been logged today in the meantime, which kept today's old plan.
  await keepPlans(days, from).then(
    (contents) => (dayPlans.value = contents.plans),
    () => undefined,
  )
}

/** The program for a backup, as it is stored. */
export async function programFile(): Promise<string> {
  await loadProgram()
  return storedText!
}

/** Whether a program from a backup can be used. */
export const readsAsProgram = (text: string) => decode(text) !== undefined

/** Puts the program from a backup in the place of this one. */
export async function replaceProgram(text: string): Promise<void> {
  const found = decode(text)
  if (!found) throw new Error('The program in the backup is damaged')
  await loadProgram().catch(() => undefined)
  if (storedText !== undefined) await Filesystem.writeFile({ ...BACKUP, data: storedText })
  await Filesystem.writeFile({ ...FILE, data: text })
  storedText = text
  programError.value = ''
  loading = Promise.resolve()
  use(found.stored, found.days)
  await Filesystem.writeFile({ ...BACKUP, data: text }).catch(() => undefined)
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
