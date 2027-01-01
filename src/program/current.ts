import settings from '../settings.json'
import { Filesystem } from '@capacitor/filesystem'
import { computed, ref, shallowRef } from 'vue'
import { describe } from '../describe'
import { inStorage, readText } from '../files'
import type { DayRecord } from '../log/log'
import { keepPlans, readLog, releasePlan } from '../log/storage'
import { bundledCsv, program as bundled } from './bundled'
import { addDays, isProgramDay, localDate, parseProgram, type ProgramDay } from './program'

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
  /** The program's first day, once it has been adjusted and its rows start later. */
  start?: string
  /** Where the program still being followed began, while this one has not. */
  lead?: string
  /** Where that one ends, if this is a next program and not that one adjusted. */
  upto?: string
}
interface Stored {
  current: Source
  previous?: Source
  /** The day it was imported. Its earlier rows are not used: those days belong to the log. */
  from: string
  /** It came from a backup, so nobody chose it on this phone. */
  restored?: true
}

const BUNDLED: Source = { name: 'Built-in program', csv: bundledCsv }

/** The name to show. Stored files know the program that came with the app by its old one. */
export const shownName = ({ name }: Source, otherwise = 'Current program') => (name === BUNDLED.name ? otherwise : name)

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

const FILE = inStorage('program.json')
// Always whole before the file itself is written, so a write cut short can only damage one of them.
const BACKUP = inStorage('program-backup.json')

const rowsFrom = ({ csv, kept = [] }: Source, from: string) => {
  if (!kept.every(isProgramDay)) throw new Error('The days before this program are damaged')
  return [...kept, ...parseProgram(csv)].filter(({ date }) => date >= from)
}

function decode(text: string | undefined): { stored: Stored; days: ProgramDay[] } | undefined {
  try {
    const stored = JSON.parse(text ?? '') as Stored
    // It comes with the app, so a newer version of the app may have a better one.
    if (stored.current.name === BUNDLED.name) stored.current.csv = bundledCsv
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
    programError.value = describe(cause)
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
  else if (texts.some((text) => text !== undefined)) throw new Error('The imported program is damaged. Import it again under Program setup.')
  else {
    program.value = bundled
    storedText = JSON.stringify({ current: BUNDLED, from: '' } satisfies Stored)
  }
  programError.value = ''
}

const allRows = (next: Source) => rowsFrom(next, '')
const endOf = (next: Source) => allRows(next).at(-1)?.date

/** Its own first day, not one of the days kept from the program before it. */
const ownFirst = ({ csv }: Source) => parseProgram(csv)[0]?.date ?? ''

/** Where the program in use began. One that ends on the same day as the one before is that one, adjusted. */
function startOfProgram(): string {
  const own = source.value
  if (own.lead && ownFirst(own) > localDate(new Date())) return own.lead
  const first = own.start ?? ownFirst(own)
  const before = previous.value
  if (own.start || !before || endOf(before) !== endOf(own)) return first
  const earlier = before.start ?? ownFirst(before)
  return earlier < first ? earlier : first
}

/** The first and last day of the program in use. */
export const programSpan = () => ({ first: startOfProgram(), last: endOf(source.value) ?? '' })

/** Where the program being followed ends, while the next one has been imported and has not begun. */
function followedUpto(today: string) {
  const { lead, upto } = source.value
  const begins = ownFirst(source.value)
  if (begins <= today) return undefined
  // A next program imported before this was recorded starts after the one before it has ended.
  const before = lead && previous.value ? endOf(previous.value) : undefined
  return upto ?? (before && before < begins ? before : undefined)
}

/** What Current program shows: one program, never that and the next one together. */
export function shownSpan() {
  const { first, last } = programSpan()
  const today = localDate(new Date())
  const upto = followedUpto(today)
  if (!upto) return { first, last }
  // Between the two, the next one is the only one left.
  return today > upto ? { first: ownFirst(source.value), last } : { first, last: upto }
}

/** Every day of the program in use, the past ones as the log has them. */
export function wholeProgram(): ProgramDay[] {
  const { first, last } = programSpan()
  return mergePlans(allRows(source.value), dayPlans.value).filter(({ date }) => date >= first && date <= last)
}

/** Replaces the program for the days that are still open. */
export async function changeProgram(next: Source): Promise<void> {
  await loadProgram().catch(() => undefined)
  const isLost = programError.value !== ''
  const from = localDate(new Date())
  const days = rowsFrom(next, from)
  // First, so the old plan of a past day is never lost. If this fails, nothing has changed.
  const { plans } = await (isLost ? readLog() : keepPlans(program.value, from))
  // Going back to the last one, which still starts where it did.
  if (next.csv === previous.value?.csv) next = { ...next, start: next.start ?? previous.value.start }
  // A next program leaves the one being followed in place until it begins. With the same last day, it is that one adjusted.
  const pending = followedUpto(from)
  const followed = pending ?? endOf(source.value) ?? ''
  const begins = ownFirst(next)
  const isNext = !isLost && begins > from && (pending !== undefined || followed >= from) && endOf(next) !== followed
  next = { ...next, upto: isNext ? (followed < begins ? followed : addDays(begins, -1)) : undefined }
  // Until a later one begins, Export has the one being followed too.
  if (!isLost && (next.kept?.length || next.upto) && begins > from) next = { ...next, lead: startOfProgram() }
  // With the same last day, and no later start than tomorrow, it is the same program adjusted.
  if (!isLost && pending === undefined && endOf(next) === endOf(source.value) && ownFirst(next) <= addDays(from, 1)) next = { ...next, start: startOfProgram() }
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
  // Today's old plan may be kept, because something is logged. Until the day is done, the new one takes its place.
  await releasePlan(from, settings.minimumMinutes).then(() => keepPlans(days, from)).then(
    (contents) => (dayPlans.value = contents.plans),
    () => undefined,
  )
}

/** The program for a backup, as it is stored. */
export async function programFile(): Promise<string> {
  await loadProgram()
  return storedText!
}

/** Undefined if it cannot be used. `earliest` is the first day it may count for, because earlier days belong to the log. */
export function programToRestore(text: string, earliest: string): string | undefined {
  const found = decode(text)
  return found && JSON.stringify({ ...found.stored, from: found.stored.from > earliest ? found.stored.from : earliest, restored: true })
}

/** Whether no program was chosen on this phone, so the one here may not be what was planned. */
export const isUntouched = () => {
  if (programError.value !== '' || storedText === undefined) return false
  const stored = JSON.parse(storedText) as Stored
  return stored.restored === true || (!stored.previous && stored.current.csv === bundledCsv)
}

/** As if there were no file, but only from a day on. */
export const bundledFrom = (from: string) => JSON.stringify({ current: BUNDLED, from } satisfies Stored)
