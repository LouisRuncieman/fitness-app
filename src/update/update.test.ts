import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({}) }))
vi.stubEnv('VITE_APP_VERSION', '0.0.57')
const SHA = 'a'.repeat(64)
const release = (build: number, file: object = {}) => ({ tag_name: `v0.0.${build}`, draft: false, assets: [{ name: 'quarter.apk', state: 'uploaded', browser_download_url: `u${build}`, digest: `sha256:${SHA}`, ...file }] })

let api: typeof import('./update')
beforeEach(async () => {
  vi.resetModules()
  api = await import('./update')
})

it('finds the highest version, not the first in the list or one that is not there yet', () => {
  const list = [release(60), release(101), release(99), release(102, { state: 'new' }), { tag_name: 'v0.0.103', assets: [] }, { ...release(104), prerelease: true }, { tag_name: 'other' }]
  expect(api.newest(list, '0.0.57')).toEqual({ version: '0.0.101', url: 'u101', sha256: SHA })
})

it('offers nothing for the same or an older one, without a checksum, or while developing', () => {
  expect(api.newest([release(57), release(56)], '0.0.57')).toBeUndefined()
  expect(api.newest([release(60, { digest: null })], '0.0.57')).toBeUndefined()
  expect(api.newest([release(60)], 'dev')).toBeUndefined()
  expect(api.newest({ message: 'x' }, '0.0.57')).toBeUndefined()
})

it('asks at most once an hour, but again after being offline', async () => {
  const get = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'))
  get.mockImplementation(async () => new Response(JSON.stringify([release(60)])))
  await expect(api.checkForUpdate()).rejects.toThrow('online')
  await api.checkForUpdate()
  expect(api.available.value?.version).toBe('0.0.60')
  await api.checkForUpdate()
  expect(get).toHaveBeenCalledTimes(2)
  await api.checkForUpdate(true)
  expect(get).toHaveBeenCalledTimes(3)
})
