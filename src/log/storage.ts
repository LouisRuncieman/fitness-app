import { Filesystem } from '@capacitor/filesystem'
import { isDayDone } from '../watch/workout'
import { inStorage, readText } from '../files'
import { createQueue } from '../queue'
import { decodeDraft, decodeEditor, encodeDraft, type Draft, type Editor } from './draft'
import type { ProgramDay } from '../program/program'
import { isPartOf } from '../recovery/night'
import { decodeLog, encodeBody, encodeDeletion, encodeEffort, encodeEntries, encodeNights, encodeOrder, encodePlanDrop, encodePlans, encodeSkipped, plansToDrop, plansToKeep, type BodyDay, type DayRecord, type LogContents, type LogEntry, type Night } from './log'

export const LOG = inStorage('log.jsonl')
// Two copies, written in turn: a write cut short can only damage one of them.
const DRAFTS = [0, 1].map((slot) => inStorage(`draft-${slot}.json`))

/** One at a time, because a workout from the watch can arrive while something typed is being saved. */
const inTurn = createQueue()

/** Only from within a turn. */
const read = async (): Promise<LogContents> => decodeLog((await readText(LOG)) ?? '')

/** Waits its turn, so it never sees half of what is being written. */
export const readLog = (): Promise<LogContents> => inTurn(read)

const append = (data: string) => inTurn(() => Filesystem.appendFile({ ...LOG, data }))

export const addEntries = (entries: LogEntry[]) => append(encodeEntries(entries))
export const deleteEntry = (id: string) => append(encodeDeletion(id))

export const saveEffort = (date: string, rpe: number | undefined) => append(encodeEffort(date, rpe))

export const saveOrder = (date: string, ids: string[]) => append(encodeOrder(date, ids))

export const saveSkipped = (date: string, exercises: string[]) => append(encodeSkipped(date, exercises))

/** Adds entries chosen from what is in the log, with no other write in between. Returns how many. */
export const addChosen = (choose: (contents: LogContents) => LogEntry[]) =>
  inTurn(async () => {
    const entries = choose(await read())
    if (entries.length > 0) await Filesystem.appendFile({ ...LOG, data: encodeEntries(entries) })
    return entries.length
  })

/** Adds what is new about each night. A detail that is missing this time stays as it was. Returns how many changed. */
export const saveNights = (found: ReadonlyMap<string, Night>) =>
  inTurn(async () => {
    const { nights } = await read()
    const changed = [...found].flatMap(([date, night]): [string, Night][] => {
      const old = nights.get(date)
      // Garmin's own numbers stay. Health Connect then only adds what is missing, and the heart rate it was read for.
      const isOlder = old?.source === 'garmin' && night.source !== 'garmin'
      const merged = isOlder ? { ...night, ...old, ...(night.pulse !== undefined && { pulse: night.pulse }), settled: night.settled } : { ...old, ...night }
      return old && Object.entries(merged).every(([key, value]) => old[key as keyof Night] === value) ? [] : [[date, merged]]
    })
    if (changed.length > 0) await Filesystem.appendFile({ ...LOG, data: encodeNights(changed) })
    return changed.length
  })

/** The nights as Garmin has them. What belongs to a night, such as its HRV, is only kept if there is one. */
export async function saveGarminNights(found: ReadonlyMap<string, Partial<Night>>): Promise<number> {
  const { nights } = await readLog()
  const isWhole = (night: Partial<Night>): night is Night => night.asleep !== undefined && night.from !== undefined && night.to !== undefined
  return saveNights(
    new Map(
      [...found].flatMap(([date, night]): [string, Night][] => {
        // Saved under another date, in another time zone.
        if (isWhole(night)) return [[[...nights].find(([, old]) => isPartOf(night, old))?.[0] ?? date, night]]
        const old = nights.get(date)
        return old?.source === 'garmin' ? [[date, { ...old, ...night }]] : []
      }),
    ),
  )
}

/** Adds what is new about each day. Returns how many changed. */
export const saveBody = (found: ReadonlyMap<string, BodyDay>) =>
  inTurn(async () => {
    const { body } = await read()
    const changed = [...found].filter(([date, day]) => Object.entries(day).some(([key, value]) => body.get(date)?.[key as keyof BodyDay] !== value))
    if (changed.length > 0) await Filesystem.appendFile({ ...LOG, data: encodeBody(changed) })
    return changed.length
  })

/** Deletes entries chosen from what is in the log. Returns how many. */
export const deleteChosen = (isChosen: (entry: LogEntry) => boolean) =>
  inTurn(async () => {
    const entries = (await read()).entries.filter(isChosen)
    if (entries.length > 0) await Filesystem.appendFile({ ...LOG, data: entries.map(({ id }) => encodeDeletion(id)).join('') })
    return entries.length
  })

interface Change {
  entries: LogEntry[]
  /** Ids of entries to delete. */
  gone: string[]
  orders: [date: string, ids: string[]][]
}

/** In one write. False if there was nothing to write. Only from within a turn. */
async function appendChange({ entries, gone, orders }: Change) {
  const data = gone.map(encodeDeletion).join('') + encodeEntries(entries) + orders.map(([date, ids]) => encodeOrder(date, ids)).join('')
  if (data) await Filesystem.appendFile({ ...LOG, data })
  return data !== ''
}

/** Adds and deletes entries, chosen from what is in the log, in one write, and puts days in order. */
export const changeChosen = <Chosen extends Change>(choose: (contents: LogContents) => Chosen) =>
  inTurn(async () => {
    const change = choose(await read())
    await appendChange(change)
    return change
  })

/** Changes an entry as it is now, because the watch may have updated it since it was shown. */
export const updateEntry = (id: string, change: (entry: LogEntry) => LogEntry) =>
  addChosen(({ entries }) => entries.filter((entry) => entry.id === id).map(change))

/** Gives the log its own copy of the plans it needs by now, and puts them in `contents` too. Only from within a turn. */
async function addPlans(contents: LogContents, program: ProgramDay[], today: string) {
  const early = plansToDrop(contents, today)
  // A day to come that was changed by hand stays, but what it was changed from is what the program says now.
  for (const [date, record] of contents.plans) {
    const day = program.find((other) => other.date === date) ?? null
    if (date <= today || !record.edited || JSON.stringify(record.day) === JSON.stringify(day)) continue
    await Filesystem.appendFile({ ...LOG, data: encodePlans([[date, { ...record, day }]]) })
    contents.plans.set(date, { ...record, day })
  }
  const missing = plansToKeep(program, contents, today)
  if (early.length + missing.length > 0) {
    await Filesystem.appendFile({ ...LOG, data: early.map(encodePlanDrop).join('') + encodePlans(missing) })
  }
  for (const date of early) contents.plans.delete(date)
  for (const [date, record] of missing) contents.plans.set(date, record)
}

/** Reads the log, after giving it its own copy of the plans it needs by now. */
export const keepPlans = (program: ProgramDay[], today: string): Promise<LogContents> =>
  inTurn(async () => {
    const contents = await read()
    await addPlans(contents, program, today)
    return contents
  })

/**
 * `keepPlans`, then each tidy-up in turn, on what the one before left. The log is read once, and again only
 * after a tidy-up wrote something, because the file grows with the years.
 */
export const readTidied = (program: ProgramDay[], today: string, tidyUps: ((contents: LogContents) => Change)[]): Promise<LogContents> =>
  inTurn(async () => {
    let contents = await read()
    await addPlans(contents, program, today)
    for (const tidyUp of tidyUps) {
      if (await appendChange(tidyUp(contents))) contents = await read()
    }
    return contents
  })

/** Lets a new program change a day that has something logged but is not done yet. One changed by hand stays. */
export const releasePlan = (date: string, minimumMinutes: number): Promise<void> =>
  inTurn(async () => {
    const { entries, plans } = await read()
    if (plans.has(date) && !plans.get(date)!.edited && !isDayDone(entries, date, minimumMinutes)) await Filesystem.appendFile({ ...LOG, data: encodePlanDrop(date) })
  })

/** The whole log as it is, damaged lines included. */
export const logFile = (): Promise<string> => inTurn(async () => (await readText(LOG)) ?? '')

let planSaves = 0
/** How often a plan was changed, to tell whether one that was read before is still the latest. */
export const plansSaved = () => planSaves

/** Changes the log's copy of a day's plan. Without `edited`, it goes back to what was prescribed. */
export const savePlan = (date: string, prescribed: ProgramDay | undefined, edited?: ProgramDay): Promise<LogContents['plans']> =>
  inTurn(async () => {
    const { plans } = await read()
    const kept = plans.get(date)
    const record: DayRecord = { day: kept ? kept.day : (prescribed ?? null), ...(edited && { edited }) }
    await Filesystem.appendFile({ ...LOG, data: encodePlans([[date, record]]) })
    planSaves++
    return plans.set(date, record)
  })

let draftVersion = 0

export async function readDraft(): Promise<Draft | undefined> {
  const texts = await Promise.all(DRAFTS.map(readText))
  const copies = texts.flatMap((text) => decodeDraft(text ?? '') ?? [])
  const newest = copies.sort((a, b) => b.version - a.version)[0]
  draftVersion = newest?.version ?? 0
  return newest?.draft
}

const draftInTurn = createQueue()

/** Writes in the order called, always over the older copy. Read the draft once before writing. */
export const writeDraft = (draft: Draft): Promise<void> =>
  draftInTurn(async () => {
    const version = draftVersion + 1
    await Filesystem.writeFile({ ...DRAFTS[version % 2]!, data: encodeDraft(draft, version) })
    // Only now, so that a failed write is retried over the same copy.
    draftVersion = version
  })

const EDITOR = inStorage('editor.json')

export const readEditor = async () => decodeEditor((await readText(EDITOR)) ?? '')

const editorInTurn = createQueue()

/** Writes in the order called. Without an editor, the stored one is cleared. */
export const writeEditor = (editor: Editor | undefined): Promise<void> =>
  editorInTurn(async () => {
    await Filesystem.writeFile({ ...EDITOR, data: JSON.stringify(editor ?? null) })
  })
