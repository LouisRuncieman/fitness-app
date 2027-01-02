import type { BodyDay, LogEntry, Night } from '../log/log'
import { addChosen, saveBody, saveGarminNights } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { createQueue } from '../queue'
import settings from '../settings.json'
import { counts } from '../watch/activity'
import { fromGarmin } from '../watch/sources'
import { newEntries, withKnownIds, workoutEntry, type WatchWorkout } from '../watch/workout'
import { cleanKey, fetchJson, fetchToken, GarminError } from './api'
import { fitnessDays, hrvDays, loadDays, measureDays, sleepDays, stepDays, summaryDays, weightDays, type Days } from './numbers'
import { readConnection, writeConnection, type Connection } from './secrets'
import { nightHrvFrom, nightsFrom, restingFrom, workoutsFrom, type FoundNights } from './workouts'

const { historyFrom, chunkDays, repeatDays, minutesBetween, olderYears: olderYearsShown } = settings.garmin

interface Request {
  /** What was read is remembered under this name. */
  name: string
  path: (from: string, to: string) => string
  read: (answer: unknown) => Days
  nights?: (answer: unknown) => FoundNights
  workouts?: (answer: unknown) => WatchWorkout[]
  isNeeded?: () => boolean
  /** How many days one request may ask for, if not as in the settings. */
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
  { name: 'steps', path: (from, to) => `/usersummary-service/stats/steps/daily/${from}/${to}`, read: stepDays, isNeeded: () => fromGarmin('steps') },
  // The same answer as above, but under its own name, so it starts from the beginning once it is chosen.
  { name: 'measures', path: (from, to) => `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, read: measureDays, isNeeded: () => fromGarmin('body') },
  // Few numbers that change slowly, so a whole year at once.
  { name: 'weight', path: (from, to) => `/weight-service/weight/all/${from}/${to}`, read: weightDays, isNeeded: () => fromGarmin('body'), chunk: 364 },
]

interface BodyResult {
  /** Days, nights and workouts added or updated. */
  added: number
  /** Why some of it could not be read. */
  problems: string[]
  /** The rest was not read because the phone is offline, which says nothing about Garmin. */
  isOffline?: true
}

const HOUR = 3_600_000
/** A deleted workout's length is not kept, so one that started a little earlier counts as the same. */
const DELETED_NEAR = 15 * 60_000
/** How long a watch may take to send a first number of a kind Garmin has never had anything for. */
const NEVER_HAD_DAYS = 14
/** A kind that has stopped coming is not asked for further back than this every time. */
const STALE_DAYS = 84

async function withToken(connection: Connection, isFresh = false): Promise<Connection & { token: string }> {
  const { token, until = 0 } = connection
  if (token && !isFresh && until - Date.now() > HOUR) return { ...connection, token }
  const renewed = { ...connection, ...(await fetchToken(connection.key)) }
  await writeConnection(renewed)
  return renewed
}

/** From the latest day Garmin had something for, and a little before, because the watch can send things late. */
function* spans(readTo: string | undefined, today: string, chunk = chunkDays): Generator<[from: string, to: string]> {
  const oldest = historyFrom < today ? historyFrom : today
  const due = readTo ? addDays(readTo, -repeatDays) : oldest
  for (let from = due < oldest ? oldest : due > today ? today : due; from <= today; from = addDays(from, chunk)) {
    const to = addDays(from, chunk - 1)
    yield [from, to < today ? to : today]
  }
}

/** What was read under other rules is read again. The second took workouts to days with exercises logged. */
const RULES = `${historyFrom} 2`
function current(connection: Connection): Connection {
  if (connection.since === RULES) return connection
  const { imported: _, older: __, olderFailed: ___, ...rest } = connection
  return { ...rest, since: RULES, read: {}, never: [], partial: {} }
}

/**
 * Adds and corrects workouts. From before the days Health Connect is checked for, a new one is not added
 * to a day with a workout typed in as a whole, which is probably the same one. Exercises alone do not say
 * how long the training took, so those days get it. Runs are always added: the numbers count a typed
 * run on the same day only once. On those days, one at the same time as a
 * workout that is logged or was deleted is that one, even if the two disagree about when it started.
 */
function saveWorkouts(found: WatchWorkout[], today: string): Promise<number> {
  const recent = addDays(today, 1 - settings.watch.daysToCheck)
  const read = found.flatMap((workout) => workoutEntry(workout, counts, new Date()) ?? [])
  return addChosen((contents) => {
    const isLogged = (id: string) => contents.entries.some((entry) => entry.id === id)
    const isTypedIn = (date: string) => contents.entries.some((entry) => entry.summary && !entry.watch && entry.date === date)
    const startOf = (id: string) => Date.parse(id.slice('watch-'.length))
    const logged = new Map(contents.entries.flatMap((entry) => (entry.watch ? [[entry.id, entry.watch.seconds] as const] : [])))
    const deleted = [...contents.seenIds].filter((id) => id.startsWith('watch-') && !logged.has(id))
    const isSameTime = ({ id, watch }: LogEntry) => {
      const [from, to] = [startOf(id), startOf(id) + watch!.seconds * 1000]
      return (
        [...logged].some(([other, seconds]) => startOf(other) < to && startOf(other) + seconds * 1000 > from) ||
        deleted.some((other) => startOf(other) >= from - DELETED_NEAR && startOf(other) < to)
      )
    }
    const known = withKnownIds(read, contents.seenIds).filter((entry) => entry.date >= recent || isLogged(entry.id) || !isSameTime(entry))
    return newEntries(known.filter(({ id, date, watch }) => date >= recent || watch!.kind.startsWith('running') || isLogged(id) || !isTypedIn(date)), contents)
  })
}

/** Puts one answer into the log. */
async function save({ read, nights, workouts }: (typeof REQUESTS)[number], answer: unknown, today: string): Promise<{ added: number; dates: string[] }> {
  const days = read(answer)
  let added = await saveBody(new Map(days))
  if (nights && fromGarmin('sleep')) added += await saveGarminNights(new Map(nights(answer)))
  if (workouts && fromGarmin('workouts')) added += await saveWorkouts(workouts(answer), today)
  return { added, dates: Array.from(days, ([date]) => date) }
}

async function readYear(year: number): Promise<BodyResult> {
  const saved = await readConnection()
  if (!saved) return { added: 0, problems: [] }
  let connection = await withToken(current(saved))
  const start = `${year}-01-01`
  // Up to where the history that is read by itself begins.
  const end = [`${year}-12-31`, addDays(historyFrom, -1)].sort()[0]!
  const today = localDate(new Date())
  const problems = new Set<string>()
  let added = 0
  let isOffline = false
  let isStopped = false
  const answers = new Map<string, unknown>()
  for (const request of REQUESTS) {
    const { name, path, isNeeded, chunk = chunkDays } = request
    if (isNeeded && !isNeeded()) continue
    try {
      const done = connection.older?.[year]?.[name]
      for (let from = done ? addDays(done, 1) : start; from <= end; from = addDays(from, chunk)) {
        const last = addDays(from, chunk - 1)
        const to = last < end ? last : end
        const url = path(from, to)
        if (!answers.has(url)) {
          try {
            answers.set(url, await fetchJson(url, connection.token))
          } catch (cause) {
            if (!(cause instanceof GarminError) || cause.refusal !== 'token') throw cause
            connection = await withToken(connection, true)
            answers.set(url, await fetchJson(url, connection.token))
          }
        }
        added += (await save(request, answers.get(url), today)).added
        // Noted, so that a year that was cut short goes on from there.
        connection = { ...connection, older: { ...connection.older, [year]: { ...connection.older?.[year], [name]: to } } }
        await writeConnection(connection)
      }
    } catch (cause) {
      if (cause instanceof GarminError && cause.refusal !== 'other') {
        if (cause.refusal === 'key') throw cause
        isOffline = cause.refusal === 'offline'
        isStopped = true
        problems.add(cause.message)
        break
      }
      problems.add(cause instanceof Error ? cause.message : String(cause))
    }
  }
  // A kind that Garmin will not give for a year must not keep the years before it out of reach: the second
  // time, the year counts as read. Not when the rest was not even asked for.
  const failed = connection.olderFailed ?? []
  const isDone = problems.size === 0 || (!isStopped && failed.includes(year))
  const others = failed.filter((other) => other !== year)
  if (isDone) {
    const { [year]: _, ...older } = connection.older ?? {}
    await writeConnection({ ...connection, older, olderFailed: others, imported: [...(connection.imported ?? []), year] })
  } else await writeConnection({ ...connection, olderFailed: isStopped ? failed : [...others, year] })
  return { added, problems: [...problems], ...(isOffline && { isOffline }) }
}

/** When Garmin was last asked, to leave it alone in between. */
let askedAt = -Infinity

async function sync(): Promise<BodyResult> {
  const saved = await readConnection()
  if (!saved) return { added: 0, problems: [] }
  let connection = await withToken(current(saved))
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
  for (const { name, path, read, nights, workouts, isNeeded, chunk } of REQUESTS) {
    if (isNeeded && !isNeeded()) continue
    const before = connection.never?.includes(name) ? undefined : connection.read?.[name]
    const cut = connection.partial?.[name]
    try {
      let had = cut?.latest
      for (const [from, to] of spans(cut?.to ?? connection.read?.[name], today, chunk)) {
        // Saved as it comes, and noted, so a long first read goes on from where it was cut short.
        const saved = await save({ name, path, read, nights, workouts }, await get(path(from, to)), today)
        added += saved.added
        had = [had ?? '', ...saved.dates].sort().at(-1) || undefined
        if (to < today) {
          connection = { ...connection, partial: { ...connection.partial, [name]: { to, ...(had && { latest: had }) } } }
          await writeConnection(connection)
        }
      }
      // Not today, or days the watch sends later would be passed over. A kind with nothing ever, or
      // nothing for long, is not asked for all the way back every time.
      const isNever = !before && !had
      const oldest = addDays(today, -(isNever ? NEVER_HAD_DAYS : STALE_DAYS))
      const latest = [before ?? '', had ?? '', oldest].sort().at(-1)!
      const never = (connection.never ?? []).filter((other) => other !== name)
      const { [name]: _, ...partial } = connection.partial ?? {}
      connection = { ...connection, partial, never: isNever ? [...never, name] : never, read: { ...connection.read, [name]: latest < today ? latest : today } }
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

/** Health Connect has a workout Garmin may not have been asked about yet, so the next check does not wait. */
export const askSoon = () => {
  askedAt = -Infinity
}

export const isConnected = () => inTurn(async () => (await readConnection()) !== undefined)

/** The years before the history that can be brought in, the latest first, and whether each one is. Undefined without a connection. */
export const olderYears = () => inTurn(async () => {
  const old = await readConnection()
  const saved = old && current(old)
  const first = Number(historyFrom.slice(0, 4)) - (historyFrom.slice(5) === '01-01' ? 1 : 0)
  return saved && Array.from({ length: olderYearsShown }, (_, back) => ({ year: first - back, isImported: saved.imported?.includes(first - back) ?? false }))
})

/** Brings in one earlier year. What could not be read is read by asking again. */
export const readOlder = (year: number): Promise<BodyResult> => inTurn(() => readYear(year))

/** Keeps the key only once Garmin has accepted it. */
export const connect = (text: string): Promise<void> =>
  inTurn(async () => {
    const key = cleanKey(text)
    if (!key) throw new GarminError('key', 'Paste the key first.')
    const token = await fetchToken(key)
    // What was read with an older key is still in the log.
    const old = await readConnection().catch(() => undefined)
    await writeConnection({ key, ...token, ...(old && { read: old.read, never: old.never, since: old.since, partial: old.partial, imported: old.imported, older: old.older, olderFailed: old.olderFailed }) })
    askedAt = -Infinity
  })

/** Reads everything again the next time, because more of it counts now. */
export const readAgain = (): Promise<void> =>
  inTurn(async () => {
    const saved = await readConnection()
    if (!saved) return void (askedAt = -Infinity)
    // The earlier years are offered again, to be read the new way.
    const { imported: _, older: __, olderFailed: ___, ...rest } = saved
    await writeConnection({ ...rest, read: {}, never: [], partial: {} })
    askedAt = -Infinity
  })

/** What was read stays in the log. */
export const disconnect = (): Promise<void> => inTurn(() => writeConnection(undefined))
