import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { computed, ref, shallowRef } from 'vue'
import type { DayRecord } from '../log/log'
import { keepPlans } from '../log/storage'
import { bundledCsv, program as bundled } from './bundled'
import { localDate, parseProgram, type ProgramDay } from './program'

/*
 * There are two sources. The program says what is prescribed: it is imported whole, and never edited
 * here. The log keeps its own copy for every day that has passed or has something logged, which can be
 * edited. So a new program only changes the days that are still open.
 */

export interface Source {
  name: string
  csv: string
}
interface Stored {
  current: Source
  previous: Source
  /** The day it was imported. Its earlier rows are not used: those days belong to the log. */
  from: string
}

const BUNDLED: Source = { name: 'Built-in program', csv: bundledCsv }

export const program = shallowRef<ProgramDay[]>(bundled)
export const source = ref<Source>(BUNDLED)
export const previous = ref<Source>()
/** The log's own copies, by date. */
export const dayPlans = shallowRef<ReadonlyMap<string, DayRecord>>(new Map())

/** What each day's plan is: the log's copy where there is one, or else the program's. */
export const schedule = computed(() => mergePlans(program.value, dayPlans.value))

export function mergePlans(days: ProgramDay[], records: ReadonlyMap<string, DayRecord>): ProgramDay[] {
  const own = [...records.values()].flatMap(({ day, edited }) => edited ?? day ?? [])
  return [...days.filter(({ date }) => !records.has(date)), ...own].sort((a, b) => a.date.localeCompare(b.date))
}

const FILE = { directory: Directory.Data, encoding: Encoding.UTF8, path: 'program.json' }
// Written after the file itself, so a write cut short can only damage one of them.
const BACKUP = { ...FILE, path: 'program-backup.json' }

const rowsFrom = ({ csv }: Source, from: string) => parseProgram(csv).filter(({ date }) => date >= from)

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
/** Without the real program, the log must not take copies from the built-in one. */
let isLost = false

/** Reads the imported program, once. Rejects if there is one but it cannot be read, and can then be tried again. */
export function loadProgram(): Promise<void> {
  loading ??= load().catch((cause) => {
    loading = undefined
    throw cause
  })
  return loading
}

async function load() {
  isLost = true
  const texts = [await readText(FILE), await readText(BACKUP)]
  const found = texts.map(decode).find(Boolean)
  if (found) use(found.stored, found.days)
  // Without a backup, the first import was cut short, so the built-in program still holds.
  else if (texts[1] !== undefined) throw new Error('The imported program is damaged. Import it again on the Program page.')
  isLost = false
}

/** Replaces the program for the days that are still open. */
export async function changeProgram(next: Source): Promise<void> {
  const from = localDate(new Date())
  const days = rowsFrom(next, from)
  // First, so the old plan of a past day is never lost. If this fails, nothing has changed.
  const { plans } = await keepPlans(isLost ? [] : program.value, from)
  const stored: Stored = { current: next, previous: isLost ? BUNDLED : source.value, from }
  const data = JSON.stringify(stored)
  await Filesystem.writeFile({ ...FILE, data })
  isLost = false
  loading = Promise.resolve()
  dayPlans.value = plans
  use(stored, days)
  // The program has changed by now, so a missing backup is no reason to say it failed.
  await Filesystem.writeFile({ ...BACKUP, data }).catch(() => undefined)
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
