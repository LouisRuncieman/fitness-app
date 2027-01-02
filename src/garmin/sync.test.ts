// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import type { Connection } from './secrets'

const native = vi.hoisted(() => ({ text: undefined as string | undefined, request: vi.fn(), file: '' }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  CapacitorHttp: { request: native.request },
  registerPlugin: () => ({ read: async () => ({ text: native.text }), write: async ({ text }: { text?: string }) => void (native.text = text) }),
}))
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: { readFile: async () => ({ data: native.file }), appendFile: async ({ data }: { data: string }) => void (native.file += data) },
}))

const NOW = new Date('2026-12-31T12:00:00')
const jwt = (hours: number) => `a.${btoa(JSON.stringify({ exp: NOW.getTime() / 1000 + hours * 3600 }))}.c`
interface Request {
  method: string
  url: string
  headers: Record<string, string>
}
/** Garmin, with an answer for some of the pages and nothing for the rest. */
let pages: Record<string, unknown>
let tokenStatus: number
const asked = (part: string) => native.request.mock.calls.map(([request]) => request as Request).filter(({ url }) => url.includes(part))
const saved = () => JSON.parse(native.text!) as Connection

let sync: typeof import('./sync')
const log = async () => (await import('../log/storage')).readLog()
beforeEach(async () => {
  localStorage.clear()
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  native.text = undefined
  native.file = ''
  pages = { dailysummaries: { data: [{ calendarDate: '2026-12-31', stress: { avgLevel: 30 }, calories: { burnedActive: 500 } }] } }
  tokenStatus = 200
  native.request.mockReset().mockImplementation(async ({ url }: Request) => {
    if (url.endsWith('/token')) return { status: tokenStatus, data: tokenStatus === 200 ? jwt(24) : 'no' }
    const page = Object.keys(pages).find((part) => url.includes(part))
    if (!page) return { status: 204, data: '' }
    return typeof pages[page] === 'number' ? { status: pages[page], data: '' } : { status: 200, data: JSON.stringify(pages[page]) }
  })
  vi.resetModules()
  sync = await import('./sync')
})

it('keeps a key once Garmin has accepted it, and reads from the start of 2026 the first time', async () => {
  await sync.connect(' ApiKey my-\nkey ')
  expect(asked('/token')[0]).toMatchObject({ method: 'POST', headers: { Authorization: 'ApiKey my-key' } })
  expect(await sync.syncBody()).toEqual({ added: 2, problems: [] })
  expect(asked('/token')).toHaveLength(1)
  const spans = asked('dailysummaries').map(({ url }) => url.split('?')[1])
  expect([spans.length, spans[0], spans.at(-1)]).toEqual([14, 'startDate=2026-01-01&endDate=2026-01-28', 'startDate=2026-12-31&endDate=2026-12-31'])
  expect(native.file).toContain('{"body":"2026-12-31","stress":30}')
  expect(native.file).not.toContain('my-key')
})

it('leaves Garmin alone for a while, then only reads the last days', async () => {
  await sync.connect('key')
  await sync.syncBody()
  native.request.mockClear()
  expect(await sync.syncBody()).toBeUndefined()
  expect(native.request).not.toHaveBeenCalled()
  expect(await sync.syncBody(true)).toEqual({ added: 0, problems: [] })
  expect(asked('dailysummaries').map(({ url }) => url.split('?')[1])).toEqual(['startDate=2026-12-28&endDate=2026-12-31'])
})

it('does not keep a key that is refused, or lose the one it had', async () => {
  tokenStatus = 401
  await expect(sync.connect('wrong')).rejects.toMatchObject({ refusal: 'key' })
  expect(native.text).toBeUndefined()
  native.text = JSON.stringify({ key: 'old' })
  await expect(sync.connect('wrong')).rejects.toMatchObject({ refusal: 'key' })
  expect(saved().key).toBe('old')
  await expect(sync.syncBody()).rejects.toMatchObject({ refusal: 'key' })
})

it('reads the rest if one kind fails, and all of that one the next time', async () => {
  pages['hrv/daily'] = 500
  await sync.connect('key')
  expect(await sync.syncBody()).toEqual({ added: 2, problems: ['Garmin answered with error 500.'] })
  expect(saved().read).toMatchObject({ summaries: '2026-12-31', measures: '2026-12-31' })
  expect(saved().read).not.toHaveProperty('variability')
  delete pages['hrv/daily']
  native.request.mockClear()
  await sync.syncBody(true)
  expect([asked('hrv/daily').length, asked('dailysummaries').length]).toEqual([14, 1])
})

it('stops when Garmin asks to wait', async () => {
  pages.dailySleep = 429
  await sync.connect('key')
  expect((await sync.syncBody())!.problems).toEqual([expect.stringContaining('wait')])
  expect(asked('hrv/daily')).toHaveLength(0)
})

it('gets a new token if the old one is about to end or was taken back', async () => {
  native.text = JSON.stringify({ key: 'key', token: 'old', until: NOW.getTime() + 1000 })
  await sync.syncBody()
  expect(asked('/token')).toHaveLength(1)
  pages.dailysummaries = 401
  expect((await sync.syncBody(true))!.problems).toHaveLength(1)
  // Not again for every page.
  expect(asked('/token')).toHaveLength(2)
})

it('forgets the key when asked', async () => {
  await sync.connect('key')
  await sync.disconnect()
  expect([native.text, await sync.isConnected()]).toEqual([undefined, false])
})

it('does not ask all the way back every time for what Garmin never has', async () => {
  await sync.connect('key')
  await sync.syncBody()
  native.request.mockClear()
  await sync.syncBody(true)
  expect(asked('hrv/daily')).toHaveLength(1)
  expect(asked('hrv/daily')[0]!.url).toContain('/2026-12-14/2026-12-31')
  // Months later too.
  vi.setSystemTime(new Date(Date.now() + 100 * 86_400_000))
  native.request.mockClear()
  // Once to catch up, and then again only the last days.
  await sync.syncBody(true)
  native.request.mockClear()
  await sync.syncBody(true)
  expect(asked('hrv/daily')).toHaveLength(1)
})

it('goes on from where Garmin stopped a long first read, and reads all again from another start', async () => {
  pages.dailysummaries = { data: [{ calendarDate: '2026-03-01', stress: { avgLevel: 30 } }] }
  await sync.connect('key')
  await sync.syncBody()
  expect(saved().since).toBe('2026-01-01 3')
  native.text = JSON.stringify({ ...saved(), since: undefined })
  native.request.mockClear()
  await sync.syncBody(true)
  expect(asked('dailysummaries')[0]!.url).toContain('startDate=2026-01-01')
})

it('goes on after being cut short, without starting again each time', async () => {
  await sync.connect('key')
  native.text = JSON.stringify({ ...saved(), since: '2026-01-01 3', partial: { variability: { to: '2026-09-09' } } })
  await sync.syncBody()
  expect(asked('hrv/daily')[0]!.url).toContain('/2026-09-06/')
  expect(saved().partial).toEqual({})
  native.request.mockClear()
  await sync.syncBody(true)
  expect(asked('hrv/daily')).toHaveLength(1)
})

it('asks again for days the watch had not sent yet', async () => {
  pages.dailysummaries = { data: [{ calendarDate: '2026-12-20', stress: { avgLevel: 30 } }] }
  await sync.connect('key')
  await sync.syncBody()
  native.request.mockClear()
  await sync.syncBody(true)
  expect(asked('dailysummaries')[0]!.url).toContain('startDate=2026-12-17')
})

it('tries again at once after being offline', async () => {
  native.text = JSON.stringify({ key: 'key' })
  native.request.mockRejectedValueOnce(new Error('offline'))
  await expect(sync.syncBody()).rejects.toMatchObject({ refusal: 'offline' })
  expect(await sync.syncBody()).toEqual({ added: 2, problems: [] })
})

const activity = (startTimeGMT: string, more = {}) => ({ startTimeGMT, startTimeLocal: startTimeGMT, activityType: { typeKey: 'strength_training' }, duration: 1800.4, averageHR: 121, maxHR: 160, activityTrainingLoad: 40, ...more })
const line = (value: unknown) => `\n${JSON.stringify(value)}`
const watch = (date: string, clock: string, more = {}) => line({ id: `watch-${date}T${clock}.000Z`, date, logged_at: '', raw_text: 'Strength · 31:00', watch: { kind: 'strengthTraining', seconds: 1860, heartRate: 118, curve: { every: 15, bpm: [100] }, ...more } })

it('takes the numbers of a workout from Garmin, and keeps its heart rate curve, RPE and id', async () => {
  native.file = watch('2026-12-30', '10:00:00').replace('"watch"', '"exercise":{"name":"","rpe":"8"},"watch"')
  pages['activities/search'] = [activity('2026-12-30 10:00:20'), activity('2026-12-31 08:00:00', { activityType: { typeKey: 'walking' } }), activity('2026-12-31 09:00:00', { activityType: { typeKey: 'treadmill_running' }, distance: 5000 })]
  await sync.connect('key')
  await sync.syncBody()
  const { entries, body } = await log()
  expect(entries.map(({ id, raw_text }) => [id, raw_text])).toEqual([
    ['watch-2026-12-30T10:00:00.000Z', 'Strength · 30:00 · avg HR 121'],
    ['watch-2026-12-31T09:00:00.000Z', 'Treadmill run 5.00 km · 30:00 · 6:00/km · avg HR 121'],
  ])
  expect(entries[0]).toMatchObject({ exercise: { rpe: '8' }, watch: { source: 'garmin', maxHeartRate: 160, curve: { bpm: [100] } } })
  expect(body.get('2026-12-31')).toMatchObject({ load: 80 })
  const before = native.file
  await sync.syncBody(true)
  expect(native.file).toBe(before)
})

it('keeps a workout on the day it was where it was done', async () => {
  pages['activities/search'] = [activity('2026-12-29 22:00:00', { startTimeLocal: '2026-12-30 07:00:00' })]
  await sync.connect('key')
  await sync.syncBody()
  expect((await log()).entries.map(({ id, date }) => [id, date])).toEqual([['watch-2026-12-29T22:00:00.000Z', '2026-12-30']])
})

it('fills in old days whatever is logged there, and leaves a deleted workout deleted', async () => {
  native.file = line({ id: 'typed', date: '2026-11-02', logged_at: '', raw_text: 'Gym 60 min', summary: true }) + line({ id: 'old-lift', date: '2026-11-03', logged_at: '', raw_text: 'Squat 5×5', exercise: { name: 'Squat' } }) + watch('2026-12-30', '10:00:00') + line({ deleted: 'watch-2026-12-30T10:00:00.000Z' })
  pages['activities/search'] = [activity('2026-11-01 10:00:00'), activity('2026-11-02 10:00:00'), activity('2026-11-03 10:00:00'), activity('2026-12-30 10:00:03')]
  await sync.connect('key')
  await sync.syncBody()
  expect((await log()).entries.map(({ id }) => id)).toEqual(['typed', 'old-lift', 'watch-2026-11-01T10:00:00.000Z', 'watch-2026-11-02T10:00:00.000Z', 'watch-2026-11-03T10:00:00.000Z'])
})

it('does not log an old run twice because the two sources disagree about when it started', async () => {
  native.file = watch('2026-11-02', '10:00:00', { kind: 'running' }) + watch('2026-11-03', '10:00:00', { kind: 'running' }) + line({ deleted: 'watch-2026-11-03T10:00:00.000Z' })
  const run = (when: string) => activity(when, { activityType: { typeKey: 'running' }, distance: 5000 })
  pages['activities/search'] = [run('2026-11-02 10:06:00'), run('2026-11-03 09:52:00'), run('2026-11-02 18:00:00')]
  await sync.connect('key')
  await sync.syncBody()
  expect((await log()).entries.map(({ id }) => id)).toEqual(['watch-2026-11-02T10:00:00.000Z', 'watch-2026-11-02T18:00:00.000Z'])
})

const NIGHT = { calendarDate: '2026-12-31', sleepTimeSeconds: 25200, sleepStartTimestampGMT: '2026-12-30T23:00:00.0', sleepEndTimestampGMT: '2026-12-31T06:30:00.0', deepSleepSeconds: 3600, remSleepSeconds: 5400, awakeSleepSeconds: 1800 }

it('takes nights from Garmin, with what belongs to them', async () => {
  native.file = line({ night: '2026-12-31', asleep: 400, from: '2026-12-30T23:05:00.000Z', to: '2026-12-31T06:30:00.000Z', pulse: 48, hrv: 60 })
  pages.dailySleep = [NIGHT]
  pages['hrv/daily'] = { hrvSummaries: [{ calendarDate: '2026-12-31', lastNightAvg: 71 }, { calendarDate: '2026-12-30', lastNightAvg: 70 }] }
  pages.dailysummaries = { data: [{ calendarDate: '2026-12-31', heartRate: { restingValue: 50 } }] }
  await sync.connect('key')
  await sync.syncBody()
  const night = { source: 'garmin', asleep: 420, from: '2026-12-30T23:00:00.000Z', to: '2026-12-31T06:30:00.000Z', deep: 60, rem: 90, awake: 30, pulse: 48, hrv: 71, resting: 50 }
  expect([...(await log()).nights]).toEqual([['2026-12-31', night]])

  // What Health Connect says later only adds what is missing.
  const { saveNights } = await import('../log/storage')
  await saveNights(new Map([['2026-12-31', { asleep: 300, from: '', to: '', pulse: 47, resting: 60, settled: true }]]))
  expect((await log()).nights.get('2026-12-31')).toEqual({ ...night, pulse: 47, settled: true })
  expect((await log()).unreadable).toBe(0)
})

it('reads a year of weight, unless that comes from Health Connect', async () => {
  const { lead } = await import('../watch/sources')
  const chooseSource = (source: 'garmin' | 'health') => lead(source, ['workouts', 'sleep', 'body'])
  pages['weight/all'] = [{ calendarDate: '2026-02-01', weight: 84 }]
  await sync.connect('key')
  await sync.syncBody()
  expect(asked('weight/all').map(({ url }) => url.split('/all/')[1])).toEqual(['2026-01-01/2026-12-30', '2026-12-31/2026-12-31'])
  expect((await log()).body.get('2026-02-01')).toEqual({ weight: 84 })
  native.request.mockClear()
  chooseSource('health')
  await sync.syncBody(true)
  expect(asked('weight/all')).toEqual([])
  chooseSource('garmin')
})

it('leaves to Health Connect what was chosen to come from there, and reads it all once that changes', async () => {
  const { lead } = await import('../watch/sources')
  const chooseSource = (source: 'garmin' | 'health') => lead(source, ['workouts', 'sleep', 'body'])
  chooseSource('health')
  pages['activities/search'] = [activity('2026-12-30 10:00:00')]
  pages.dailySleep = [NIGHT]
  pages['steps/daily'] = [{ calendarDate: '2026-12-30', totalSteps: 9000 }]
  await sync.connect('key')
  await sync.syncBody()
  const first = await log()
  expect([first.entries, first.nights.size, first.body.get('2026-12-30')]).toEqual([[], 0, { load: 40 }])
  expect(asked('steps/daily')).toEqual([])
  chooseSource('garmin')
  await sync.readAgain()
  await sync.syncBody()
  const second = await log()
  // Steps are not part of the choice.
  expect([second.entries.length, second.nights.size, second.body.get('2026-12-30')?.steps]).toEqual([1, 1, undefined])
})

it('takes everything from Garmin without Health Connect, whatever was preferred', async () => {
  const { lead, setHealthConnected } = await import('../watch/sources')
  const chooseSource = (source: 'garmin' | 'health') => lead(source, ['workouts', 'sleep', 'body'])
  chooseSource('health')
  setHealthConnected(false)
  pages['steps/daily'] = [{ calendarDate: '2026-12-30', totalSteps: 9000 }]
  await sync.connect('key')
  await sync.syncBody()
  expect((await log()).body.get('2026-12-30')?.steps).toBe(9000)
  setHealthConnected(true)
  chooseSource('garmin')
})

it('brings in whichever earlier year is asked for, and goes on with one that was cut short', async () => {
  await sync.connect('key')
  await sync.syncBody()
  const imported = async () => (await sync.olderYears())!.filter(({ isImported }) => isImported).map(({ year }) => year)
  expect((await sync.olderYears())!.map(({ year }) => year).slice(0, 2)).toEqual([2025, 2024])
  pages = { dailysummaries: 500 }
  expect((await sync.readOlder(2025)).problems).not.toEqual([])
  expect(await imported()).toEqual([])
  // Refused twice, it counts as read.
  await sync.readOlder(2025)
  expect(await imported()).toEqual([2025])
  await sync.readAgain()
  expect(await imported()).toEqual([])
  native.request.mockClear()
  pages = { dailysummaries: { data: [{ calendarDate: '2024-03-01', stress: { avgLevel: 20 } }] } }
  expect(await sync.readOlder(2024)).toEqual({ added: 1, problems: [] })
  const spans = asked('dailysummaries').map(({ url }) => url.split('?')[1])
  expect([spans[0], spans.at(-1)]).toEqual(['startDate=2024-01-01&endDate=2024-01-28', 'startDate=2024-12-30&endDate=2024-12-31'])
  expect(native.file).toContain('{"body":"2024-03-01","stress":20}')
  expect([await imported(), saved().older]).toEqual([[2024], {}])
})

it('offers a year again that was brought in under the old rules', async () => {
  native.text = JSON.stringify({ key: 'key', since: '2026-01-01', imported: [2025], read: { summaries: '2026-12-31' } })
  expect((await sync.olderYears())!.filter(({ isImported }) => isImported)).toEqual([])
  await sync.syncBody()
  expect([saved().since, saved().imported, asked('dailysummaries')[0]!.url.includes('startDate=2026-01-01')]).toEqual(['2026-01-01 3', undefined, true])
})
