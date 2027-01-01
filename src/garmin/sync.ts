import type { BodyDay, Night } from '../log/log'
import { addChosen, saveBody, saveGarminNights } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { createQueue } from '../queue'
import settings from '../settings.json'
import { counts } from '../watch/activity'
import { fromGarmin, stepsFromGarmin } from '../watch/sources'
import { newEntries, withKnownIds, workoutEntry, type WatchWorkout } from '../watch/workout'
import { cleanKey, fetchJson, fetchToken, GarminError } from './api'
import { fitnessDays, hrvDays, loadDays, measureDays, sleepDays, stepDays, summaryDays, weightDays, type Days } from './numbers'
import { readConnection, writeConnection, type Connection } from './secrets'
import { nightHrvFrom, nightsFrom, restingFrom, workoutsFrom, type FoundNights } from './workouts'

const { historyDays, chunkDays, repeatDays, minutesBetween } = settings.garmin

interface Request {
  /** What was read is remembered under this name. */
  name: string
  path: (from: string, to: string) => string
  read: (answer: unknown) => Days
  nights?: (answer: unknown) => FoundNights
  workouts?: (answer: unknown) => WatchWorkout[]
  isNeeded?: () => boolean
  /** How far back, and how many days one request may ask for, if not as in the settings. */
  history?: number
  chunk?: number
}

/** Each is asked for by itself, so one that Garmin refuses does not keep the others away. */
const REQUESTS: Request[] = [
  // First, because the next two belong to a night.
  { name: 'nights', path: (from, to) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`, read: sleepDays, nights: nightsFrom },
  { name: 'summaries', path: (from, to) => `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, read: summaryDays, nights: restingFrom },
  { name: 'variability', path: (from, to) => `/hrv-service/hrv/daily/${from}/${to}`, read: hrvDays, nights: nightHrvFrom },
  { name: 'fitness', path: (from, to) => `/metrics-service/metrics/maxmet/daily/${from}/${to}`, read: fitnessDays },
  { name: 'activities', path: (from, to) => `/activitylist-service/activities/search/activities?startDate=${from}&endDate=${to}&start=0&limit=200`, read: loadDays, workouts: workoutsFrom },
  { name: 'steps', path: (from, to) => `/usersummary-service/stats/steps/daily/${from}/${to}`, read: stepDays, isNeeded: stepsFromGarmin },
  // The same answer as above, but under its own name, so it starts from the beginning once it is chosen.
  { name: 'measures', path: (from, to) => `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, read: measureDays, isNeeded: fromGarmin },
  // Few numbers that change slowly, so a whole year at once.
  { name: 'weight', path: (from, to) => `/weight-service/weight/all/${from}/${to}`, read: weightDays, isNeeded: fromGarmin, history: 364, chunk: 364 },
]

export interface BodyResult {
  /** Days, nights and workouts added or updated. */
  added: number
  /** Why some of it could not be read. */
  problems: string[]
  /** The rest was not read because the phone is offline, which says nothing about Garmin. */
  isOffline?: true
}

const HOUR = 3_600_000
/** How long a watch may take to send a first number of a kind Garmin has never had anything for. */
const NEVER_HAD_DAYS = 14

async function withToken(connection: Connection, isFresh = false): Promise<Connection & { token: string }> {
  const { token, until = 0 } = connection
  if (token && !isFresh && until - Date.now() > HOUR) return { ...connection, token }
  const renewed = { ...connection, ...(await fetchToken(connection.key)) }
  await writeConnection(renewed)
  return renewed
}

/** From the latest day Garmin had something for, and a little before, because the watch can send things late. */
function* spans(readTo: string | undefined, today: string, history = historyDays, chunk = chunkDays): Generator<[from: string, to: string]> {
  const oldest = addDays(today, 1 - history)
  const due = readTo ? addDays(readTo, -repeatDays) : oldest
  for (let from = due < oldest ? oldest : due > today ? today : due; from <= today; from = addDays(from, chunk)) {
    const to = addDays(from, chunk - 1)
    yield [from, to < today ? to : today]
  }
}

/**
 * Adds and corrects workouts. From before the days Health Connect is checked for, a new one is only
 * added to a day without a log, because on the others it was probably typed in.
 */
function saveWorkouts(found: WatchWorkout[], today: string): Promise<number> {
  const recent = addDays(today, 1 - settings.watch.daysToCheck)
  const read = found.flatMap((workout) => workoutEntry(workout, counts, new Date()) ?? [])
  return addChosen((contents) => {
    const isLogged = (key: 'id' | 'date', value: string) => contents.entries.some((entry) => entry[key] === value)
    return newEntries(withKnownIds(read, contents.seenIds).filter(({ id, date }) => date >= recent || isLogged('id', id) || !isLogged('date', date)), contents)
  })
}

/** When Garmin was last asked, to leave it alone in between. */
let askedAt = -Infinity

async function sync(): Promise<BodyResult> {
  const saved = await readConnection()
  if (!saved) return { added: 0, problems: [] }
  let connection = await withToken(saved)
  const ask = async (path: string) => {
    try {
      return await fetchJson(path, connection.token)
    } catch (cause) {
      if (!(cause instanceof GarminError) || cause.refusal !== 'token') throw cause
      // Taken back before its time. A new one shows whether the key still works.
      connection = await withToken(connection, true)
      return fetchJson(path, connection.token)
    }
  }
  /** Two kinds can be in the same answer. */
  const answers = new Map<string, unknown>()
  const get = async (path: string) => {
    if (!answers.has(path)) answers.set(path, await ask(path))
    return answers.get(path)
  }
  const today = localDate(new Date())
  const problems = new Set<string>()
  let added = 0
  let isOffline = false
  for (const { name, path, read, nights, workouts, isNeeded, history, chunk } of REQUESTS) {
    if (isNeeded && !isNeeded()) continue
    try {
      const found: [string, BodyDay][] = []
      const foundNights: [string, Partial<Night>][] = []
      const foundWorkouts: WatchWorkout[] = []
      for (const [from, to] of spans(connection.read?.[name], today, history, chunk)) {
        const answer = await get(path(from, to))
        found.push(...read(answer))
        if (nights && fromGarmin()) foundNights.push(...nights(answer))
        if (workouts && fromGarmin()) foundWorkouts.push(...workouts(answer))
      }
      added += await saveBody(new Map(found))
      if (foundNights.length > 0) added += await saveGarminNights(new Map(foundNights))
      if (foundWorkouts.length > 0) added += await saveWorkouts(foundWorkouts, today)
      // Not today, or days the watch sends later would be passed over.
      // Not today, or days the watch sends later would be passed over. A kind with nothing ever is not
      // asked for all the way back every time, so its day moves along until something comes.
      const before = connection.never?.includes(name) ? undefined : connection.read?.[name]
      const isNever = !before && found.length === 0
      const latest = isNever ? addDays(today, -NEVER_HAD_DAYS) : [before ?? '', ...found.map(([date]) => date)].sort().at(-1)!
      const never = (connection.never ?? []).filter((other) => other !== name)
      connection = { ...connection, never: isNever ? [...never, name] : never, read: { ...connection.read, [name]: latest < today ? latest : today } }
    } catch (cause) {
      if (cause instanceof GarminError && cause.refusal !== 'other') {
        // The rest would be refused as well.
        await writeConnection(connection)
        if (cause.refusal === 'key') throw cause
        if (cause.refusal === 'offline') {
          askedAt = -Infinity
          isOffline = true
        }
        problems.add(cause.message)
        break
      }
      problems.add(cause instanceof Error ? cause.message : String(cause))
    }
  }
  await writeConnection(connection)
  return { added, problems: [...problems], ...(isOffline && { isOffline }) }
}

const inTurn = createQueue()

/** Undefined if it was read only a moment ago. */
export const syncBody = (isAsked = false): Promise<BodyResult | undefined> =>
  inTurn(async () => {
    if (!isAsked && Date.now() - askedAt < minutesBetween * 60_000) return undefined
    askedAt = Date.now()
    try {
      return await sync()
    } catch (cause) {
      // No signal when the app was opened, so the next time may be better.
      if (cause instanceof GarminError && cause.refusal === 'offline') askedAt = -Infinity
      throw cause
    }
  })

export const isConnected = () => inTurn(async () => (await readConnection()) !== undefined)

/** Keeps the key only once Garmin has accepted it. */
export const connect = (text: string): Promise<void> =>
  inTurn(async () => {
    const key = cleanKey(text)
    if (!key) throw new GarminError('key', 'Paste the key first.')
    const token = await fetchToken(key)
    // What was read with an older key is still in the log.
    const old = await readConnection().catch(() => undefined)
    await writeConnection({ key, ...token, ...(old?.read && { read: old.read, never: old.never }) })
    askedAt = -Infinity
  })

/** Reads everything again the next time, because more of it counts now. */
export const readAgain = (): Promise<void> =>
  inTurn(async () => {
    const saved = await readConnection()
    if (saved) await writeConnection({ ...saved, read: {}, never: [] })
    askedAt = -Infinity
  })

/** What was read stays in the log. */
export const disconnect = (): Promise<void> => inTurn(() => writeConnection(undefined))
