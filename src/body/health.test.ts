import { beforeEach, expect, it, vi } from 'vitest'
import type { BodyDay } from '../log/log'
import { addDays, localDate } from '../program/program'

const health = vi.hoisted(() => ({ isAvailable: vi.fn(), checkAuthorization: vi.fn(), readSamples: vi.fn(), queryAggregated: vi.fn() }))
const storage = vi.hoisted(() => ({ readLog: vi.fn(), saveBody: vi.fn() }))
vi.mock('@capgo/capacitor-health', () => ({ Health: health }))
vi.mock('../log/storage', () => storage)
const { syncMeasures } = await import('./health')

const today = localDate(new Date())
const body = new Map<string, BodyDay>()
const at = (back: number) => `${addDays(today, -back)}T08:00:00`

beforeEach(() => {
  body.clear()
  for (const mock of [...Object.values(health), ...Object.values(storage)]) mock.mockReset()
  storage.readLog.mockImplementation(async () => ({ body }))
  storage.saveBody.mockImplementation(async (days: Map<string, BodyDay>) => {
    for (const [date, day] of days) body.set(date, { ...body.get(date), ...day })
    return days.size
  })
  health.readSamples.mockResolvedValue({ samples: [] })
  health.queryAggregated.mockResolvedValue({ samples: [] })
})

it('reads a weighing from before the days usually checked', async () => {
  health.readSamples.mockResolvedValue({ samples: [{ startDate: at(20), value: 80.04 }] })
  await syncMeasures(['weight'])
  expect(body.get(addDays(today, -20))).toEqual({ weight: 80 })
})

it('counts only what it read itself, not what came from Garmin', async () => {
  body.set(today, { weight: 80, floors: 3, systolic: 120, diastolic: 80 })
  expect((await syncMeasures(['bloodPressure'])).found).toEqual({ systolic: 1, diastolic: 1 })
})

it('keeps what could be read when one kind fails', async () => {
  health.readSamples.mockImplementation(async ({ dataType }: { dataType: string }) => {
    if (dataType === 'weight') throw new Error('rate limited')
    return { samples: [{ startDate: at(0), value: 21 }] }
  })
  const result = await syncMeasures(['weight', 'bodyFat'])
  expect(result).toMatchObject({ added: 1, problem: expect.stringContaining('rate limited') })
  expect(body.get(today)).toEqual({ bodyFat: 21 })
})
