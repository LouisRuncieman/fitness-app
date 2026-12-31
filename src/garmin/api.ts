import { CapacitorHttp } from '@capacitor/core'

/*
 * Garmin's Personal API, for one's own data: https://developer.garmin.com/gc-developer-program/personal/personal-api/
 * The phone asks Garmin directly. These requests are made by Android, because a web page may not make them.
 */

const HOST = 'https://personal.connectapi.garmin.com'
const TOKEN = `${HOST}/personalapitoken-service/personal-api/personal-api-key/token`

/** `key`: Garmin does not accept the key. `busy`: too many requests, so try later. `offline`: not reached at all. */
export type Refusal = 'key' | 'token' | 'busy' | 'offline' | 'other'

export class GarminError extends Error {
  constructor(
    readonly refusal: Refusal,
    message: string,
  ) {
    super(message)
  }
}

async function request(method: 'GET' | 'POST', url: string, authorization: string) {
  try {
    return await CapacitorHttp.request({ method, url, headers: { Accept: '*/*', Authorization: authorization }, responseType: 'text', connectTimeout: 15_000, readTimeout: 30_000 })
  } catch {
    // Without its own message, which could repeat the request.
    throw new GarminError('offline', 'Garmin could not be reached. Is the phone online?')
  }
}

function check(status: number, refusal: Refusal) {
  if (status >= 200 && status < 300) return
  if (status === 429) throw new GarminError('busy', 'Garmin asks to wait a while before the next refresh.')
  if (refusal === 'key' && [400, 401, 403].includes(status)) throw new GarminError('key', 'Garmin does not accept this key. It may have ended or been deleted.')
  if (status === 401) throw new GarminError('token', 'Garmin did not let the app in.')
  throw new GarminError('other', `Garmin answered with error ${status}.`)
}

/** Copied from a web page, so perhaps with spaces or line breaks. */
export const cleanKey = (text: string) => text.replace(/^\s*ApiKey\s+/i, '').replace(/\s/g, '')

/** When a token ends, in milliseconds. It says so itself. */
function endOf(token: string): number {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { exp: unknown }
    if (typeof exp === 'number') return exp * 1000
  } catch {
    // Handled below.
  }
  throw new GarminError('other', 'Garmin gave an answer the app does not understand.')
}

/** Exchanges the key for a token that works for a day. */
export async function fetchToken(key: string): Promise<{ token: string; until: number }> {
  const { status, data } = await request('POST', TOKEN, `ApiKey ${key}`)
  check(status, 'key')
  const token = String(data).trim()
  return { token, until: endOf(token) }
}

/** Undefined if Garmin has nothing there. */
export async function fetchJson(path: string, token: string): Promise<unknown> {
  const { status, data } = await request('GET', HOST + path, `Bearer ${token}`)
  check(status, 'token')
  if (status === 204 || data === undefined || data === null || data === '') return undefined
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data) as unknown
  } catch {
    throw new GarminError('other', 'Garmin gave an answer the app does not understand.')
  }
}
