import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HealthDataType } from '@capgo/capacitor-health'
import type { Night } from '../log/log'

const GARMIN = 'com.garmin.android.apps.connectmobile'
const { health, log } = vi.hoisted(() => ({
  health: { isAvailable: vi.fn(), checkAuthorization: vi.fn(), readSamples: vi.fn() },
  log: { text: '' },
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capgo/capacitor-health', () => ({ Health: health }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: { readFile: async () => ({ data: log.text }), appendFile: async ({ data }: { data: string }) => void (log.text += data) },
}))
const { syncRecovery } = await import('./sync')
const { forgetLog, readLog } = await import('../log/storage')

const sample = (startDate: string, endDate: string, value = 0, sourceId = GARMIN) => ({ startDate, endDate, value, sourceId })
const ALL: HealthDataType[] = ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability']
let samples: Record<string, unknown[]>
const nights = async (): Promise<[string, Night][]> => [...(await readLog()).nights]

// The nights below are in this time zone, wherever the tests run.
beforeEach(() => {
  vi.stubEnv('TZ', 'UTC')
  log.text = ''
  forgetLog()
  vi.useFakeTimers({ now: new Date('2026-12-30T09:00:00Z'), toFake: ['Date'] })
  const pulse = Array.from({ length: 420 }, (_, index) => {
    const time = new Date(Date.parse('2026-12-29T23:00:00Z') + index * 60_000).toISOString()
    return sample(time, time, 52)
  })
  samples = { sleep: [sample('2026-12-29T23:00:00Z', '2026-12-30T06:00:00Z'), sample('2026-12-29T22:00:00Z', '2026-12-30T08:00:00Z', 0, 'other.app')], heartRate: pulse }
  health.readSamples.mockReset().mockImplementation(async ({ dataType }: { dataType: string }) => {
    if (!samples[dataType]) throw new Error('not allowed')
    return { samples: samples[dataType] }
  })
})

afterEach(() => vi.unstubAllEnvs())

it('stores a night once, and works without what is not shared', async () => {
  expect(await syncRecovery(ALL)).toEqual({ added: 1, nights: 1, pulse: 1, resting: 0, hrv: 0, problem: 'not allowed' })
  expect(await nights()).toEqual([['2026-12-30', { asleep: 420, from: '2026-12-29T23:00:00.000Z', to: '2026-12-30T06:00:00.000Z', pulse: 52, settled: false }]])
  expect((await syncRecovery(ALL)).added).toBe(0)
})

it('adds what comes later, and never loses a detail', async () => {
  const { heartRate } = samples
  delete samples.heartRate
  await syncRecovery(ALL)
  samples.heartRate = heartRate!
  samples.restingHeartRate = [sample('2026-12-30T00:00:00Z', '2026-12-30T00:00:00Z', 49)]
  expect(await syncRecovery(ALL)).toMatchObject({ added: 1, resting: 1 })
  delete samples.heartRate
  delete samples.restingHeartRate
  expect((await syncRecovery(ALL)).added).toBe(0)
  expect((await nights())[0]![1]).toMatchObject({ pulse: 52, resting: 49 })
})

it('reads the heartbeats of a night until all of them can be there', async () => {
  const { heartRate } = samples
  samples.heartRate = heartRate!.slice(0, 60).map((beat) => ({ ...(beat as object), value: 62 }))
  await syncRecovery(ALL)
  samples.heartRate = heartRate!
  vi.setSystemTime(new Date('2026-12-31T09:00:00Z'))
  await syncRecovery(ALL)
  expect((await nights())[0]![1]).toMatchObject({ pulse: 52, settled: false })
  await syncRecovery(ALL)
  expect((await nights())[0]![1]).toMatchObject({ pulse: 52, settled: true })
  health.readSamples.mockClear()
  expect((await syncRecovery(ALL)).added).toBe(0)
  expect(health.readSamples.mock.calls.map(([{ dataType }]) => dataType)).not.toContain('heartRate')
})

it('only asks for what is allowed', async () => {
  expect(await syncRecovery(['sleep'])).toEqual({ added: 1, nights: 1, pulse: 0, resting: 0, hrv: 0 })
  expect(health.readSamples).toHaveBeenCalledTimes(1)
})

it('keeps the dates of nights after a flight', async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles')
  samples.sleep = [27, 28, 29].map((day) => sample(`2026-12-${day}T06:00:00Z`, `2026-12-${day}T14:00:00Z`))
  await syncRecovery(ALL)
  const before = await nights()
  expect(before.map(([date]) => date)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29'])
  vi.stubEnv('TZ', 'Asia/Tokyo')
  samples.sleep = samples.sleep.concat(sample('2026-12-29T15:30:00Z', '2026-12-29T22:00:00Z'))
  await syncRecovery(ALL)
  expect((await nights()).map(([date, { asleep }]) => [date, asleep])).toEqual([...before.map(([date]) => [date, 480]), ['2026-12-30', 390]])
})

it('does not pull a night into the day of the doze before it', async () => {
  const night = sample('2026-12-28T22:30:00Z', '2026-12-29T06:30:00Z')
  vi.setSystemTime(new Date('2026-12-29T23:40:00Z'))
  samples.sleep = [night, sample('2026-12-29T22:30:00Z', '2026-12-29T23:30:00Z')]
  await syncRecovery(ALL)
  vi.setSystemTime(new Date('2026-12-30T09:00:00Z'))
  samples.sleep = [night, sample('2026-12-29T22:30:00Z', '2026-12-30T07:00:00Z')]
  await syncRecovery(ALL)
  expect((await nights()).map(([date, { asleep }]) => [date, asleep])).toEqual([['2026-12-29', 480], ['2026-12-30', 510]])
})

it('takes the variability of the night itself', async () => {
  samples.heartRateVariability = [sample('2026-12-29T23:30:00Z', '', 60), sample('2026-12-30T05:00:00Z', '', 50), sample('2026-12-30T22:30:00Z', '', 10)]
  vi.setSystemTime(new Date('2026-12-30T23:00:00Z'))
  await syncRecovery(ALL)
  expect((await nights())[0]![1].hrv).toBe(55)
})

it('says so when sleep cannot be read', async () => {
  delete samples.sleep
  await expect(syncRecovery(ALL)).rejects.toThrow('not allowed')
  expect(log.text).toBe('')
})
