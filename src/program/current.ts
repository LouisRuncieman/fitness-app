import settings from '../settings.json'
import { Filesystem } from '@capacitor/filesystem'
import { ref } from 'vue'
import { describe } from '../describe'
import { inStorage, readText } from '../files'
import { keepPlans, readLog, releasePlan } from '../log/storage'
import { bundledCsv, program as bundled } from './bundled'
import { addDays, isProgramDay, localDate, parseProgram, type ProgramDay } from './program'
import { dayPlans, mergePlans, program, programError } from './state'

export { dayPlans, mergePlans, plansLoaded, program, programError, schedule } from './state'

/*
 * There are two sources. The program says what is prescribed: it is imported whole, and never edited
 * here. The log keeps its own copy for every day that has passed or has something logged, which can be
 * edited. So a new program only changes the days that are still open.
 */

export interface Span {
  first: string
  last: string
}

/** A program that is or was followed. Its days are in the log once they have passed, so this is all that is kept of it. */
export interface Followed extends Span {
  /** What the imported file or text was called. */
  name?: string
  /** What the user calls it, and has written about it. */
  title?: string
  notes?: string
}

export interface Source {
  name: string
  csv: string
  /** Days of the program before it, up to the first day of this one. */
  kept?: ProgramDay[]
  /** The days of each program followed, oldest first, without overlaps. The last one is this one. */
  spans?: Followed[]
  /** As written before `spans`: where this one began once adjusted, and where the one still followed began. */
  start?: string
  lead?: string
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

export const source = ref<Source>(BUNDLED)
export const previous = ref<Source>()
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

const earliest = (...dates: string[]) => dates.sort()[0]!

/** The programs followed, for one stored before they were written down. */
function spansOf(own: Source, before: Source | undefined): Followed[] {
  // The program that came with the app may end on another day in a newer version of it.
  if (own.spans) return own.name === BUNDLED.name && own.spans.length === 1 ? [{ ...own.spans[0]!, last: endOf(own) ?? '' }] : own.spans
  const last = endOf(own) ?? ''
  const begins = own.start ?? ownFirst(own)
  if (own.start) return [{ first: begins, last }]
  if (own.upto && own.lead) return [{ first: own.lead, last: own.upto }, { first: begins, last }]
  // A next program corrected before it began, from before where the other ends was written down.
  if (own.lead && own.lead < begins && before?.lead && endOf(before) === last) {
    const ended = own.kept?.filter(({ date }) => date < begins).at(-1)?.date ?? addDays(begins, -1)
    return [{ first: own.lead, last: ended }, { first: begins, last }]
  }
  // One that ends on the same day as the one before is that one, adjusted.
  if (before && endOf(before) === last) return [{ first: earliest(before.start ?? ownFirst(before), begins), last }]
  if (!own.lead || own.lead >= begins) return [{ first: begins, last }]
  const ended = earliest((before && endOf(before)) ?? begins, addDays(begins, -1))
  return [{ first: own.lead, last: ended }, { first: begins, last }]
}

/** What Current program shows: the program today is in, or else the next one, or else the last. */
export function shownSpan(): Span {
  const spans = spansOf(source.value, previous.value)
  const today = localDate(new Date())
  const { first, last } = spans.find((span) => today <= span.last) ?? spans.at(-1)!
  return { first, last }
}

/** Only the name of the latest one added is known from its source. */
const named = (spans: Followed[], own: Source) =>
  spans.map((span, index) => (index === spans.length - 1 && !span.name && shownName(own, '') ? { ...span, name: shownName(own, '') } : span))

/** Every program followed, oldest first. */
export const programs = (): Followed[] =>
  // What was pasted in used to be named for how it got there.
  named(spansOf(source.value, previous.value), source.value).map((span) => (span.name ? { ...span, name: span.name.replace(/^Pasted on /, 'Added on ') } : span))

/** Notes what the user calls a program, and has written about it. The program is the one that starts on `first`. */
export async function describeProgram(first: string, details: Pick<Followed, 'title' | 'notes'>): Promise<void> {
  await loadProgram()
  const stored = JSON.parse(storedText!) as Stored
  const spans = programs().map((span) => (span.first === first ? { ...span, ...details } : span))
  stored.current = { ...source.value, spans }
  // The text of the program that came with the app is not what the file must keep.
  const data = JSON.stringify(stored)
  await Filesystem.writeFile({ ...BACKUP, data: storedText! })
  await Filesystem.writeFile({ ...FILE, data })
  storedText = data
  source.value = stored.current
  await Filesystem.writeFile({ ...BACKUP, data }).catch(() => undefined)
}

/** From the first day of the program shown to the last day of any that has been added. */
export const programSpan = (): Span => ({ first: shownSpan().first, last: endOf(source.value) ?? '' })

/**
 * The programs followed once `next` is added. With the same last day as one of them, it is that one adjusted or
 * corrected, and begins no later. Whatever began on or after its first day is replaced by it.
 */
function spansWith(next: Source, before: Followed[]): Followed[] {
  const last = endOf(next) ?? ''
  // Going back to the last one brings back where that began.
  const known = next.csv === previous.value?.csv ? [...before, ...spansOf(previous.value, undefined)] : before
  const same = known.filter((span) => span.last === last)
  // An export taken while the next one waits has both in it. They stay two programs.
  const isBoth = before.some((span) => same.some((other) => span.last < other.first) && ownFirst(next) <= span.first)
  const first = earliest(...(isBoth ? [] : [ownFirst(next)]), ...same.map((span) => span.first))
  const earlier = before.filter((span) => span.first < first).map((span) => (span.last < first ? span : { ...span, last: addDays(first, -1) }))
  // Adjusted, extended or corrected, it is still called what it was. Nothing written about what it replaces is lost.
  const replaced = before.filter((span) => span.first >= first || span.last === last)
  // Only with nothing replaced is it one gone back to, and then what was written is with the one before.
  const kept = replaced.length > 0 ? replaced : same.slice(-1)
  const title = (kept.find((span) => span.last === last) ?? kept.find((span) => span.first === first))?.title
  const written = kept.flatMap((span) => span.notes ?? [])
  // Paragraph by paragraph where two are put together, so going back and forth does not say anything twice.
  const notes = written.length > 1 ? [...new Set(written.join('\n\n').split('\n\n'))].join('\n\n') : written[0]
  const name = shownName(next, '')
  return [...earlier, { first, last, ...(name && { name }), ...(title && { title }), ...(notes && { notes }) }]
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
  const { name, csv, kept } = next
  const own: Source = { name, csv, ...(kept && { kept }) }
  next = { ...own, spans: spansWith(own, isLost ? [] : programs()) }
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
