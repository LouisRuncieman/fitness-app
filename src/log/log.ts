import { asStored } from './units'
import { isProgramDay, type ProgramDay } from '../program/program'
import { formatExercise, parseExercise, tidy, type Exercise } from './exercise'

/** Heart rate during a workout: the average of each `every` seconds, or null where there was no reading. */
export interface HeartCurve {
  every: number
  bpm: (number | null)[]
}

/** What the watch recorded, kept as numbers for later use. */
export interface WatchDetails {
  kind: string
  seconds: number
  metres?: number
  /** The average. */
  heartRate?: number
  maxHeartRate?: number
  curve?: HeartCurve
  /** Garmin itself. Without it, Health Connect. */
  source?: 'garmin'
}

export interface LogEntry {
  id: string
  /** The training day, YYYY-MM-DD in phone local time. */
  date: string
  /** When it was saved, ISO 8601 in UTC. */
  logged_at: string
  /** The entry as one readable line: what was typed, or a summary of the watch's workout. */
  raw_text: string
  /** Only on entries that came from the watch. */
  watch?: WatchDetails
  /** The typed fields. With `watch`, only the RPE and notes added to it, and no name. */
  exercise?: Exercise
  /** Everything that was said, if it was logged by voice. */
  spoken?: string
  /** More sets of the line above, so it stands for no other line of the plan. */
  extra?: true
  /** Shared by the moves of one circuit or superset. */
  circuit?: string
  /** The planned exercise this was logged from, as one line. */
  planned?: string
  /** The first free text of an entry from before the log had fields, once it has been edited. */
  original_text?: string
  /** Its fields were read by the app from `original_text`. A day from before 2027 still counts it as it did then: without a time. */
  fromWords?: true
  /** The whole workout typed in by hand, for when the watch has none. Its time is in `exercise`. */
  summary?: true
  /** A plain tick for the daily minimum. */
  minimum?: true
  /** A plain tick for the whole planned session. */
  program?: true
}

/** A whole workout, from the watch or typed in. The exercises next to it are parts of it. */
export const isWhole = ({ watch, summary }: LogEntry) => !!(watch || summary)
/** Says that something was done, but not what. */
export const isTick = ({ minimum, program }: LogEntry) => !!(minimum || program)
/** One exercise that was typed in, or ticked off from the plan. */
export const isExercise = (entry: LogEntry) => !isWhole(entry) && !isTick(entry)

export function byDate(entries: LogEntry[]): Map<string, LogEntry[]> {
  const days = new Map<string, LogEntry[]>()
  for (const entry of entries) {
    const day = days.get(entry.date)
    if (day) day.push(entry)
    else days.set(entry.date, [entry])
  }
  return days
}

/** The log's own copy of a day's plan, which a new program does not change. */
export interface DayRecord {
  /** As prescribed. Null if the program had nothing for this day. */
  day: ProgramDay | null
  /** What it was changed to in the app. */
  edited?: ProgramDay
}

/** How one night went, by the day it ended on. */
export interface Night {
  /** Minutes. */
  asleep: number
  /** ISO 8601. */
  from: string
  to: string
  /** Minutes, if the watch tells the stages apart. */
  awake?: number
  deep?: number
  rem?: number
  /** Heart rate in the calmest half hour of it. */
  pulse?: number
  /** The watch's own resting heart rate that day. */
  resting?: number
  /** Heart rate variability (RMSSD) in milliseconds. */
  hrv?: number
  /** All its heartbeats were read well after it ended, so there is no need to read them again. */
  settled?: boolean
  /** Garmin itself. Without it, Health Connect. */
  source?: 'garmin'
}

/** What is known about a day as a whole. All of it may be missing. Only the steps can come from Health Connect. */
export interface BodyDay {
  /** Body Battery, from 5 to 100: the highest and lowest of the day. */
  battery?: number
  batteryLow?: number
  /** The last one the watch sent, and when that was, ISO 8601. */
  batteryNow?: number
  batteryAt?: string
  /** The average, from 1 to 100. */
  stress?: number
  /** Of the night before, from 1 to 100. */
  sleepScore?: number
  /** Of the week before: balanced, unbalanced, low or poor. */
  hrvStatus?: string
  vo2Max?: number
  /** Garmin's own training load of the day. */
  load?: number
  steps?: number
  /** In kilograms. */
  weight?: number
  /** In percent. */
  bodyFat?: number
  /** Blood pressure, in mmHg. */
  systolic?: number
  diastolic?: number
  /** Burned by moving, in kilocalories. */
  calories?: number
  floors?: number
  /** A minute, on average. */
  breaths?: number
  /** In the blood, in percent, on average. */
  oxygen?: number
}

export interface LogContents {
  entries: LogEntry[]
  /** How hard each day's whole session was, from 1 to 10, by date. */
  efforts: Map<string, number>
  /** By date. */
  nights: Map<string, Night>
  /** By date. */
  body: Map<string, BodyDay>
  /** By date. */
  plans: Map<string, DayRecord>
  /** Planned exercises that will not be done, each as one line, by date. */
  skipped: Map<string, string[]>
  /** Lines that could not be read. They stay in the file. */
  unreadable: number
  /** Every id ever saved, including deleted entries. */
  seenIds: Set<string>
  /** Whether a backup was ever restored into it. */
  restored: boolean
}

/** As it is written to the log. */
const written = (typed: Exercise): Exercise => tidy(asStored(typed))

export function createEntry(id: string, date: string, now: Date, typed: Exercise): LogEntry {
  const exercise = written(typed)
  return { id, date, logged_at: now.toISOString(), raw_text: formatExercise(exercise), exercise }
}

/** An edited entry keeps its id, day and first save time. The watch's own summary cannot be changed. */
export function editEntry(entry: LogEntry, typed: Exercise): LogEntry {
  const exercise = written(typed)
  // A name that was not touched stays as it was saved, whatever the exercise list calls it by now.
  if (entry.exercise && typed.name === entry.exercise.name) exercise.name = entry.exercise.name
  if (entry.watch) return { ...entry, exercise }
  const { fromWords, ...rest } = entry
  // Choosing the right name says nothing new about how long it took.
  const sameTime = (exercise.time ?? '') === ((entry.exercise ?? written(parseExercise(entry.raw_text))).time ?? '')
  const edited: LogEntry = { ...rest, ...((fromWords || !entry.exercise) && sameTime && { fromWords: true as const }), exercise, raw_text: formatExercise(exercise) }
  // Turned into another exercise, it is no longer more sets of the line above.
  if (entry.extra && entry.exercise?.name !== exercise.name) delete edited.extra
  if (entry.exercise) return edited
  // Free text is only rewritten if something was changed, and is kept even then.
  if (edited.raw_text === formatExercise(parseExercise(entry.raw_text))) return entry
  return { ...edited, original_text: entry.raw_text }
}

/*
 * The file has one JSON object per line: an entry, { "deleted": id }, or a day's plan as
 * { "plan": date, day, edited }. It is only ever added to: a later entry with the same id, or plan
 * with the same date, replaces the earlier one. { "droppedPlan": date } takes a plan away.
 * { "effort": date, "rpe": 7 } is the day's session RPE, or null once it is cleared.
 * { "order": date, "ids": [...] } puts that day's entries in another order.
 * { "skipped": date, "exercises": [...] } are the planned exercises of that day that will not be done. The
 * latest line counts, so an empty list takes it back.
 * { "night": date, asleep, ... } is what the watch knows about the sleep before that day.
 * { "body": date, battery, ... } is what is known about that day as a whole.
 * { "restored": time } marks where a backup was put in.
 * Each addition starts with a line break, so a line cut short by a crash cannot damage the next one.
 */
export const encodeEntries = (entries: LogEntry[]) => entries.map((entry) => `\n${JSON.stringify(entry)}`).join('')
export const encodeDeletion = (id: string) => `\n${JSON.stringify({ deleted: id })}`

export const encodePlans = (plans: Iterable<[date: string, record: DayRecord]>) =>
  [...plans].map(([plan, record]) => `\n${JSON.stringify({ plan, ...record })}`).join('')

/** Without an RPE, it is cleared. */
export const encodeEffort = (date: string, rpe: number | undefined) => `\n${JSON.stringify({ effort: date, rpe: rpe ?? null })}`

/** The entries of a day in the order they should have. */
export const encodeOrder = (date: string, ids: string[]) => `\n${JSON.stringify({ order: date, ids })}`

/** All of that day\u2019s planned exercises that will not be done. */
export const encodeSkipped = (date: string, exercises: string[]) => `\n${JSON.stringify({ skipped: date, exercises })}`

export const encodeNights = (nights: Iterable<[date: string, night: Night]>) => [...nights].map(([night, details]) => `\n${JSON.stringify({ night, ...details })}`).join('')

export const encodeBody = (days: Iterable<[date: string, day: BodyDay]>) => [...days].map(([body, details]) => `\n${JSON.stringify({ body, ...details })}`).join('')

/** Marks where a backup was restored. What comes after it was logged on this phone. */
export const encodeRestored = (now: Date) => `\n${JSON.stringify({ restored: now.toISOString() })}`

/** Forgets the log's copy of a day. */
export const encodePlanDrop = (date: string) => `\n${JSON.stringify({ droppedPlan: date })}`

/** Days still to come only have a copy if the phone's date was wrong. They belong to the program. */
export const plansToDrop = ({ entries, plans }: LogContents, today: string): string[] =>
  [...plans].filter(([date, { edited }]) => date > today && !edited && !entries.some((entry) => entry.date === date)).map(([date]) => date)

/** Days that need their own copy by now: those that have passed, and today once something is logged. */
export function plansToKeep(program: ProgramDay[], { entries, plans }: LogContents, today: string): [string, DayRecord][] {
  const isLogged = entries.some(({ date }) => date === today)
  const due = program.filter(({ date }) => !plans.has(date) && (date < today || (date === today && isLogged)))
  const missing = due.map((day): [string, DayRecord] => [day.date, { day }])
  // A rest day with something logged stays a rest day.
  if (isLogged && !plans.has(today) && !program.some(({ date }) => date === today)) missing.push([today, { day: null }])
  return missing
}

/** The entries that had an RPE taken off, so that each reads as the same one every time. */
const withoutRpe = new WeakMap<LogEntry, LogEntry>()

/** A circuit has no RPE, so one saved on its moves from before is not kept. A move left on its own is not a circuit. */
function dropCircuitRpe(entries: LogEntry[]): LogEntry[] {
  const circuits = new Map<string, LogEntry[]>()
  for (const entry of entries) {
    const key = entry.circuit && `${entry.date} ${entry.circuit}`
    if (!key) continue
    const moves = circuits.get(key)
    if (moves) moves.push(entry)
    else circuits.set(key, [entry])
  }
  const rated = new Set<LogEntry>()
  // Rounds written one by one are still one exercise.
  for (const moves of circuits.values()) if (new Set(moves.map((move) => move.exercise?.name.toLowerCase())).size > 1) for (const move of moves) if (move.exercise?.rpe !== undefined) rated.add(move)
  if (rated.size === 0) return entries
  return entries.map((entry) => {
    if (!rated.has(entry)) return entry
    let bare = withoutRpe.get(entry)
    if (!bare) {
      const { rpe: _, ...exercise } = entry.exercise!
      withoutRpe.set(entry, (bare = { ...entry, exercise }))
    }
    return bare
  })
}

/** What the lines so far add up to, so that a new line can be added without reading all the others again. */
export interface LogState {
  entries: Map<string, LogEntry>
  efforts: LogContents['efforts']
  nights: LogContents['nights']
  body: LogContents['body']
  plans: LogContents['plans']
  orders: Map<string, string[]>
  skipped: LogContents['skipped']
  seenIds: Set<string>
  unreadable: number
  restored: boolean
}

export const emptyLog = (): LogState => ({ entries: new Map(), efforts: new Map(), nights: new Map(), body: new Map(), plans: new Map(), orders: new Map(), skipped: new Map(), seenIds: new Set(), unreadable: 0, restored: false })

/** Takes in more of the file: all of it, or what was just added to it. */
export function addLines(state: LogState, text: string): void {
  const { entries, plans, efforts, nights, body, orders, skipped, seenIds } = state
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const value = parseLine(line)
    if (isEntry(value)) {
      entries.set(value.id, value)
      seenIds.add(value.id)
    } else if (typeof value?.deleted === 'string') entries.delete(value.deleted)
    else if (typeof value?.droppedPlan === 'string') plans.delete(value.droppedPlan)
    else if (typeof value?.effort === 'string' && value.rpe === null) efforts.delete(value.effort)
    else if (typeof value?.effort === 'string' && typeof value.rpe === 'number') efforts.set(value.effort, value.rpe)
    else if (isOrder(value)) orders.set(value.order, value.ids)
    else if (isSkipped(value)) skipped.set(value.skipped, value.exercises)
    else if (isNight(value)) {
      const { night, ...details } = value
      // Added to what was known, so two backups together lose nothing.
      nights.set(night, { ...nights.get(night), ...details })
    } else if (typeof value?.body === 'string') {
      const { body: date, ...details } = value
      body.set(value.body, { ...body.get(String(date)), ...details })
    } else if (isPlan(value)) plans.set(value.plan, { day: value.day, ...(value.edited && { edited: value.edited }) })
    else if (typeof value?.restored === 'string') state.restored = true
    else state.unreadable++
  }
}

/** The log as it stands. A copy, which later lines do not change. */
export function contentsOf({ entries, efforts, nights, body, plans, orders, skipped, unreadable, seenIds, restored }: LogState): LogContents {
  return {
    entries: inOrder(dropCircuitRpe([...entries.values()]), orders),
    efforts: new Map(efforts),
    nights: new Map(nights),
    body: new Map(body),
    plans: new Map(plans),
    skipped: new Map(skipped),
    unreadable,
    seenIds: new Set(seenIds),
    restored,
  }
}

export function decodeLog(text: string): LogContents {
  const state = emptyLog()
  addLines(state, text)
  return contentsOf(state)
}

/** The entries named in a day's order take each other's places. All others stay where they are. */
function inOrder(entries: LogEntry[], orders: Map<string, string[]>): LogEntry[] {
  if (orders.size === 0) return entries
  const result = [...entries]
  // Once for all days, because after years there are many of both.
  const byDate = new Map<string, number[]>()
  entries.forEach(({ date }, index) => {
    if (!orders.has(date)) return
    const places = byDate.get(date)
    if (places) places.push(index)
    else byDate.set(date, [index])
  })
  for (const [date, ids] of orders) {
    const places = (byDate.get(date) ?? []).filter((index) => ids.includes(entries[index]!.id))
    const sorted = places.map((index) => entries[index]!).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    places.forEach((place, index) => (result[place] = sorted[index]!))
  }
  return result
}

function isNight(value: unknown): value is Night & { night: string } {
  const { night, asleep, from, to } = (value ?? {}) as Record<string, unknown>
  return typeof night === 'string' && typeof asleep === 'number' && typeof from === 'string' && typeof to === 'string'
}

function isOrder(value: unknown): value is { order: string; ids: string[] } {
  const { order, ids } = (value ?? {}) as Record<string, unknown>
  return typeof order === 'string' && Array.isArray(ids) && ids.every((id) => typeof id === 'string')
}

function isSkipped(value: unknown): value is { skipped: string; exercises: string[] } {
  const { skipped, exercises } = (value ?? {}) as Record<string, unknown>
  return typeof skipped === 'string' && Array.isArray(exercises) && exercises.every((text) => typeof text === 'string')
}

function parseLine(line: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(line)
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

function isPlan(value: unknown): value is DayRecord & { plan: string } {
  const { plan, day, edited } = (value ?? {}) as Record<string, unknown>
  const fits = (candidate: unknown) => isProgramDay(candidate) && candidate.date === plan
  return typeof plan === 'string' && (day === null || fits(day)) && (edited === undefined || fits(edited))
}

function isEntry(value: unknown): value is LogEntry {
  const entry = value as Partial<Record<keyof LogEntry, unknown>> | undefined
  const isText = (field: unknown) => typeof field === 'string'
  const { exercise, watch } = entry ?? {}
  // A line that does not fit is counted as unreadable and stays in the file. Taken in, it could break every page.
  const isExercise = typeof exercise === 'object' && exercise !== null && 'name' in exercise && Object.values(exercise).every(isText)
  return [entry?.id, entry?.date, entry?.logged_at, entry?.raw_text].every(isText) && (exercise === undefined || isExercise) && (watch === undefined || isWatch(watch))
}

function isWatch(value: unknown): boolean {
  const { kind, seconds, curve } = (value ?? {}) as Record<string, unknown>
  const { every, bpm } = (curve ?? {}) as Record<string, unknown>
  const isCurve = typeof every === 'number' && Array.isArray(bpm) && bpm.every((beat) => beat === null || typeof beat === 'number')
  return typeof kind === 'string' && typeof seconds === 'number' && (curve === undefined || isCurve)
}
