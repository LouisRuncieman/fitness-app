import type { BodyDay } from '../log/log'
import { saveBody } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { createQueue } from '../queue'
import settings from '../settings.json'
import { cleanKey, fetchJson, fetchToken, GarminError } from './api'
import { fitnessDays, hrvDays, loadDays, sleepDays, summaryDays, type Days } from './numbers'
import { readConnection, writeConnection, type Connection } from './secrets'

const { historyDays, chunkDays, repeatDays, minutesBetween } = settings.garmin

/** Each is asked for by itself, so one that Garmin refuses does not keep the others away. */
const SOURCES: { name: string; path: (from: string, to: string) => string; read: (answer: unknown) => Days }[] = [
  { name: 'summary', path: (from, to) => `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, read: summaryDays },
  { name: 'sleep', path: (from, to) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`, read: sleepDays },
  { name: 'hrv', path: (from, to) => `/hrv-service/hrv/daily/${from}/${to}`, read: hrvDays },
  { name: 'fitness', path: (from, to) => `/metrics-service/metrics/maxmet/daily/${from}/${to}`, read: fitnessDays },
  { name: 'load', path: (from, to) => `/activitylist-service/activities/search/activities?startDate=${from}&endDate=${to}&start=0&limit=200`, read: loadDays },
]

export interface BodyResult {
  /** Days added or updated. */
  added: number
  /** Why some of it could not be read. */
  problems: string[]
}

const HOUR = 3_600_000

async function withToken(connection: Connection, isFresh = false): Promise<Connection & { token: string }> {
  const { token, until = 0 } = connection
  if (token && !isFresh && until - Date.now() > HOUR) return { ...connection, token }
  const renewed = { ...connection, ...(await fetchToken(connection.key)) }
  await writeConnection(renewed)
  return renewed
}

/** From the latest day Garmin had something for, and a little before, because the watch can send things late. */
function* spans(readTo: string | undefined, today: string): Generator<[from: string, to: string]> {
  const oldest = addDays(today, 1 - historyDays)
  const due = readTo ? addDays(readTo, -repeatDays) : oldest
  for (let from = due < oldest ? oldest : due > today ? today : due; from <= today; from = addDays(from, chunkDays)) {
    const to = addDays(from, chunkDays - 1)
    yield [from, to < today ? to : today]
  }
}

/** When Garmin was last asked, to leave it alone in between. */
let askedAt = -Infinity

async function sync(): Promise<BodyResult> {
  const saved = await readConnection()
  if (!saved) return { added: 0, problems: [] }
  let connection = await withToken(saved)
  const get = async (path: string) => {
    try {
      return await fetchJson(path, connection.token)
    } catch (cause) {
      if (!(cause instanceof GarminError) || cause.refusal !== 'token') throw cause
      // Taken back before its time. A new one shows whether the key still works.
      connection = await withToken(connection, true)
      return fetchJson(path, connection.token)
    }
  }
  const today = localDate(new Date())
  const problems = new Set<string>()
  let added = 0
  for (const { name, path, read } of SOURCES) {
    try {
      const found: [string, BodyDay][] = []
      for (const [from, to] of spans(connection.read?.[name], today)) found.push(...read(await get(path(from, to))))
      added += await saveBody(new Map(found))
      // Not today, or days the watch sends later would be passed over.
      const latest = [connection.read?.[name] ?? '', ...found.map(([date]) => date)].sort().at(-1)!
      if (latest) connection = { ...connection, read: { ...connection.read, [name]: latest < today ? latest : today } }
    } catch (cause) {
      if (cause instanceof GarminError && cause.refusal !== 'other') {
        // The rest would be refused as well.
        await writeConnection(connection)
        if (cause.refusal === 'key') throw cause
        if (cause.refusal === 'offline') askedAt = -Infinity
        problems.add(cause.message)
        break
      }
      problems.add(cause instanceof Error ? cause.message : String(cause))
    }
  }
  await writeConnection(connection)
  return { added, problems: [...problems] }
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
    const read = await readConnection().then((old) => old?.read, () => undefined)
    await writeConnection({ key, ...token, ...(read && { read }) })
    askedAt = -Infinity
  })

/** What was read stays in the log. */
export const disconnect = (): Promise<void> => inTurn(() => writeConnection(undefined))
