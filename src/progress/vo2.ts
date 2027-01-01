import type { BodyDay } from '../log/log'
import { addDays } from '../program/program'

interface Known {
  date: string
  value: number
}

/** It is only measured now and then. `before` is from about a month earlier. Undefined if the latest one is old. */
export function latestVo2Max(body: ReadonlyMap<string, BodyDay>, today: string): (Known & { before?: number }) | undefined {
  const known = [...body].flatMap(([date, { vo2Max }]): Known[] => (vo2Max !== undefined && date <= today ? [{ date, value: vo2Max }] : [])).sort((a, b) => a.date.localeCompare(b.date))
  const latest = known.at(-1)
  if (!latest || latest.date < addDays(today, -60)) return undefined
  const before = known.filter(({ date }) => date <= addDays(latest.date, -28) && date >= addDays(latest.date, -42)).at(-1)
  return { ...latest, ...(before && { before: before.value }) }
}
