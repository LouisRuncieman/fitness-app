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
beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  native.text = undefined
  native.file = ''
  pages = { dailysummaries: { data: [{ calendarDate: '2026-12-31', stress: { avgLevel: 30 } }] } }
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

it('keeps a key once Garmin has accepted it, and reads 12 weeks the first time', async () => {
  await sync.connect(' ApiKey my-\nkey ')
  expect(asked('/token')[0]).toMatchObject({ method: 'POST', headers: { Authorization: 'ApiKey my-key' } })
  expect(await sync.syncBody()).toEqual({ added: 1, problems: [] })
  expect(asked('/token')).toHaveLength(1)
  expect(asked('dailysummaries').map(({ url }) => url.split('?')[1])).toEqual([
    'startDate=2026-10-09&endDate=2026-11-05',
    'startDate=2026-11-06&endDate=2026-12-03',
    'startDate=2026-12-04&endDate=2026-12-31',
  ])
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
  expect(await sync.syncBody()).toEqual({ added: 1, problems: ['Garmin answered with error 500.'] })
  expect(saved().read).toEqual({ summary: '2026-12-31' })
  delete pages['hrv/daily']
  native.request.mockClear()
  await sync.syncBody(true)
  expect([asked('hrv/daily').length, asked('dailysummaries').length]).toEqual([3, 1])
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
  expect(await sync.syncBody()).toEqual({ added: 1, problems: [] })
})
