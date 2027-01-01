import { beforeEach, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({ install: vi.fn(async () => {}), remove: vi.fn(async () => {}) }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({ install: native.install, addListener: async () => ({ remove: native.remove }) }) }))
vi.stubEnv('VITE_APP_VERSION', '0.0.57')
const SHA = 'a'.repeat(64)
const release = (build: number, file: object = {}) => ({ tag_name: `v0.0.${build}`, draft: false, assets: [{ name: 'quarter.apk', state: 'uploaded', browser_download_url: `u${build}`, digest: `sha256:${SHA}`, ...file }] })

let api: typeof import('./update')
beforeEach(async () => {
  vi.resetModules()
  api = await import('./update')
})

it('offers a later version', () => {
  expect(api.newer(release(101), '0.0.57')).toEqual({ version: '0.0.101', url: 'u101', sha256: SHA })
})

it.each([
  ['the same one', release(57)],
  ['an older one', release(56)],
  ['one from a branch', { ...release(60), prerelease: true }],
  ['one that is still being uploaded', release(60, { state: 'new' })],
  ['one without its file', { ...release(60), assets: [] }],
  ['one without a checksum', release(60, { digest: null })],
  ['something else', { tag_name: 'other' }],
  ['an error', { message: 'x' }],
])('does not offer %s', (_, answer) => expect(api.newer(answer, '0.0.57')).toBeUndefined())

it('offers nothing while developing', () => expect(api.newer(release(60), 'dev')).toBeUndefined())

it('asks at most every two minutes, but again after being offline', async () => {
  const get = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'))
  get.mockImplementation(async () => new Response(JSON.stringify(release(60))))
  await expect(api.checkForUpdate()).rejects.toThrow('online')
  // The list has every build of every branch, so the newest from main could be missing from its first page.
  expect(get.mock.calls[0]![0]).toMatch(/\/releases\/latest$/)
  await api.checkForUpdate()
  expect(api.available.value?.version).toBe('0.0.60')
  await api.checkForUpdate()
  expect(get).toHaveBeenCalledTimes(2)
  await api.checkForUpdate(true)
  expect(get).toHaveBeenCalledTimes(3)
  // A later version that came out in the meantime takes the place of the one on offer.
  get.mockImplementation(async () => new Response(JSON.stringify(release(61))))
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 60_000)
  await api.checkForUpdate()
  expect(api.available.value?.version).toBe('0.0.61')
})

it('hands Android the checksum of the file', async () => {
  const { url, sha256 } = api.newer(release(60), '0.0.57')!
  await api.install({ version: '0.0.60', url, sha256 }, () => {})
  expect(native.install).toHaveBeenCalledWith({ url: 'u60', sha256: SHA })
  expect(native.remove).toHaveBeenCalled()
})
