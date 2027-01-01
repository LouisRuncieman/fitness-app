import { Health } from '@capgo/capacitor-health'
import { Capacitor } from '@capacitor/core'
import type { BodyDay } from '../log/log'
import { readLog, saveBody } from '../log/storage'
import { addDays, localDate } from '../program/program'
import { createQueue } from '../queue'
import settings from '../settings.json'

/** The watch can send the last days late, and the last known day was read before it was over. */
const REPEAT_DAYS = 3

export async function canReadSteps(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || !(await Health.isAvailable()).available) return false
  return (await Health.checkAuthorization({ read: ['steps'] })).readAuthorized.includes('steps')
}

export interface StepsResult {
  /** Days added or updated. */
  added: number
  /** Days with steps, of those checked. */
  found: number
}

/** The steps of each day, of the phone and the watch together. Health Connect leaves out what both of them counted. */
async function sync(): Promise<StepsResult> {
  const now = new Date()
  const today = localDate(now)
  const { body } = await readLog()
  const found = new Map<string, BodyDay>()
  const days = Array.from({ length: settings.watch.daysToCheck }, (_, back) => addDays(today, -back))
  const latest = days.find((date) => body.get(date)?.steps !== undefined) ?? today
  const repeatFrom = addDays(latest, 1 - REPEAT_DAYS)
  for (const date of days) {
    if (date < repeatFrom && body.get(date)?.steps !== undefined) continue
    // Day by day, because a day is not always 24 hours.
    const end = new Date(`${addDays(date, 1)}T00:00:00`)
    const { samples } = await Health.queryAggregated({
      dataType: 'steps',
      startDate: new Date(`${date}T00:00:00`).toISOString(),
      endDate: (end < now ? end : now).toISOString(),
      bucket: 'day',
      aggregation: 'sum',
    })
    const steps = Math.round(samples.reduce((sum, { value }) => sum + value, 0))
    if (steps > 0) found.set(date, { steps })
  }
  const added = await saveBody(found)
  const known = (await readLog()).body
  return { added, found: days.filter((date) => known.get(date)?.steps !== undefined).length }
}

const inTurn = createQueue()
export const syncSteps = (): Promise<StepsResult> => inTurn(sync)
