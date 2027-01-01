import { beforeEach, expect, it, vi } from 'vitest'
import type { LogContents, LogEntry } from '../log/log'

const GARMIN = 'com.garmin.android.apps.connectmobile'
const { health, log } = vi.hoisted(() => ({
  health: { isAvailable: vi.fn(), checkAuthorization: vi.fn(), queryWorkouts: vi.fn(), queryAggregated: vi.fn(), readSamples: vi.fn() },
  log: { entries: [] as LogEntry[], deleted: [] as string[] },
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capgo/capacitor-health', () => ({ Health: health }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('../log/storage', () => ({
  readLog: async () => ({ entries: log.entries, seenIds: new Set([...log.entries.map(({ id }) => id), ...log.deleted]) }),
  addChosen: async (choose: (contents: LogContents) => LogEntry[]) => {
    const seenIds = new Set([...log.entries.map(({ id }) => id), ...log.deleted])
    const before = log.entries.length
    return log.entries.push(...choose({ entries: log.entries, efforts: new Map(), nights: new Map(), body: new Map(), plans: new Map(), skipped: new Map(), unreadable: 0, seenIds, restored: false })) - before
  },
}))
const { getAccess, syncWorkouts } = await import('./watch')

const workout = (change: object = {}) => ({
  workoutType: 'running',
  startDate: '2026-12-30T12:00:00Z',
  endDate: '2026-12-30T12:20:00Z',
  duration: 1200,
  totalDistance: 4000,
  sourceId: GARMIN,
  ...change,
})

beforeEach(() => {
  log.entries = []
  log.deleted = []
  health.isAvailable.mockResolvedValue({ available: true })
  health.queryAggregated.mockResolvedValue({ samples: [{ value: 150 }] })
  health.readSamples.mockReset().mockResolvedValue({ samples: [] })
})

it('tells full, partial and no access apart', async () => {
  const granted = (...readAuthorized: string[]) => {
    health.checkAuthorization.mockResolvedValue({ readAuthorized })
    return getAccess()
  }
  expect(await granted('workouts', 'distance', 'heartRate', 'calories')).toBe('full')
  expect(await granted('workouts')).toBe('partial')
  expect(await granted('distance')).toBe('none')
  health.isAvailable.mockResolvedValue({ available: false })
  expect(await getAccess()).toBe('unsupported')
})

it('logs only what the watch recorded and what counts, once, even when checked twice at once', async () => {
  health.queryWorkouts.mockResolvedValue({
    workouts: [workout(), workout({ workoutType: 'walking' }), workout({ sourceId: 'com.strava' })],
  })
  const [first, second] = await Promise.all([syncWorkouts('full'), syncWorkouts('full')])
  expect(first).toEqual({ added: 1, found: 2, otherApps: ['com.strava'] })
  expect(second.added).toBe(0)
  expect(log.entries.map(({ raw_text }) => raw_text)).toEqual(['Run 4.00 km · 20:00 · 5:00/km · avg HR 150'])
})

it('still logs a workout whose heart rate cannot be read', async () => {
  health.queryWorkouts.mockResolvedValue({ workouts: [workout()] })
  health.queryAggregated.mockRejectedValue(new Error('rate limited'))
  expect((await syncWorkouts('full')).added).toBe(1)
  expect(log.entries[0]!.raw_text).toBe('Run 4.00 km · 20:00 · 5:00/km')
})

it('keeps the heart rate during a workout, and reads it only until it is complete', async () => {
  health.queryWorkouts.mockResolvedValue({ workouts: [workout()] })
  const sample = (minute: number, value: number, sourceId = GARMIN) => ({ value, sourceId, startDate: `2026-12-30T12:${String(minute).padStart(2, '0')}:00Z` })
  // The workout itself often comes first.
  await syncWorkouts('full')
  log.entries[0]!.exercise = { name: '', notes: 'windy' }
  health.readSamples.mockResolvedValue({ samples: [...Array(21).keys()].map((minute) => sample(minute, 120 + minute)).concat(sample(3, 200, 'other')) })
  expect((await syncWorkouts('full')).added).toBe(1)
  const { watch, exercise } = log.entries.at(-1)!
  expect([watch!.maxHeartRate, watch!.curve!.every, watch!.curve!.bpm.length, watch!.curve!.bpm[0], exercise!.notes]).toEqual([140, 15, 80, 120, 'windy'])
  log.entries = [log.entries.at(-1)!]
  vi.useFakeTimers({ now: new Date('2026-12-30T20:00:00Z'), toFake: ['Date'] })
  expect((await syncWorkouts('full')).added).toBe(0)
  expect(health.readSamples).toHaveBeenCalledTimes(3)
  vi.setSystemTime(new Date('2027-01-01T20:00:00Z'))
  expect((await syncWorkouts('full')).added).toBe(0)
  expect(health.readSamples).toHaveBeenCalledTimes(3)
  // Without its average, there is still something to wait for.
  delete log.entries[0]!.watch!.heartRate
  expect((await syncWorkouts('full')).added).toBe(1)
  vi.useRealTimers()
})

it('does not let two workouts that start together take turns', async () => {
  health.queryWorkouts.mockResolvedValue({ workouts: [workout(), workout({ workoutType: 'other', duration: 3600 })] })
  expect((await syncWorkouts('full')).added).toBe(1)
  expect((await syncWorkouts('full')).added).toBe(0)
})

it('writes nothing when a read fails, and works the next time', async () => {
  health.queryWorkouts.mockRejectedValueOnce(new Error('rate limited')).mockResolvedValue({ workouts: [workout()] })
  await expect(syncWorkouts('full')).rejects.toThrow('rate limited')
  expect(log.entries).toEqual([])
  expect((await syncWorkouts('partial')).added).toBe(1)
  expect(log.entries[0]!.raw_text).toBe('Run 4.00 km · 20:00 · 5:00/km')
})

it('leaves a deleted workout alone', async () => {
  health.queryWorkouts.mockResolvedValue({ workouts: [workout()] })
  await syncWorkouts('full')
  log.deleted = [log.entries[0]!.id]
  log.entries = []
  health.readSamples.mockClear()
  expect((await syncWorkouts('full')).added).toBe(0)
  expect(health.readSamples).not.toHaveBeenCalled()
})
