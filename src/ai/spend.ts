import { ref } from 'vue'
import settings from '../settings.json'
import { level } from './level'

/*
 * The most that AI may cost in a calendar month (UTC, as Anthropic counts it), set per level in
 * settings.json. EVERY call to an AI goes through `spend`, which sets aside the dearest the call could
 * be before it is made. One that would not fit is not made.
 *
 * Whoever makes the call must turn the SDK's retries off, as each try can be billed. Server tools and
 * one-hour cache writes are not priced here, so they must not be used without adding them.
 *
 * This count is on the phone, so removing the app forgets it. The limit that cannot be got round is the
 * one set in Anthropic's Console for the account the key belongs to.
 */

const { monthlyUsd, usdPerMillionTokens } = settings.aiLevels
export type Model = keyof typeof usdPerMillionTokens

export interface Usage {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

interface Ledger {
  month: string
  usd: number
}

const KEY = 'aiSpend'
const monthNow = () => new Date().toISOString().slice(0, 7)

function read(): Ledger {
  const month = monthNow()
  const text = localStorage.getItem(KEY)
  if (text === null) return { month, usd: 0 }
  try {
    const saved = JSON.parse(text) as Ledger
    if (typeof saved.month !== 'string' || !Number.isFinite(saved.usd) || saved.usd < 0) throw new Error('damaged')
    // A clock set back does not give a month again.
    return saved.month >= month ? saved : { month, usd: 0 }
  } catch {
    // There is no telling what was spent, so nothing more is until next month.
    const spent = { month, usd: Math.max(...Object.values(monthlyUsd)) }
    localStorage.setItem(KEY, JSON.stringify(spent))
    return spent
  }
}

const ledger = ref(read())

/** Returns the month it was counted in. */
function add(usd: number): string {
  const now = read()
  ledger.value = { month: now.month, usd: Math.max(0, now.usd + usd) }
  localStorage.setItem(KEY, JSON.stringify(ledger.value))
  return now.month
}

export const spentThisMonth = () => (ledger.value.month >= monthNow() ? ledger.value.usd : 0)
export const limitThisMonth = () => monthlyUsd[level.value]

export function costOf(model: Model, usage: Usage): number {
  const price = usdPerMillionTokens[model]
  return (
    (usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite) /
    1_000_000
  )
}

export class OverLimit extends Error {}

/**
 * Makes one call. `most` is the most it can use: no fewer input tokens than are sent, and the
 * max_tokens asked for. If the call fails, what was set aside stays counted, as it may have been billed.
 */
export async function spend<T extends { usage: Usage }>(model: Model, most: { input: number; output: number }, call: () => Promise<T>): Promise<T> {
  const price = usdPerMillionTokens[model]
  // As if all of the input were written to the cache, which is the dearest.
  const worst = (most.input * Math.max(price.input, price.cacheWrite) + most.output * price.output) / 1_000_000
  if (!(worst > 0) || read().usd + worst > limitThisMonth()) throw new OverLimit('This month’s AI limit is used up.')
  const month = add(worst)
  const result = await call()
  const cost = costOf(model, result.usage)
  // Without a clear bill, what was set aside stays. A call that ran into a new month changes nothing there.
  if (Number.isFinite(cost) && read().month === month) add(cost - worst)
  return result
}
