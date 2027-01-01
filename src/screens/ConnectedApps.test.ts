// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ connect: vi.fn(), disconnect: vi.fn(), isConnected: vi.fn(), syncBody: vi.fn(), readAgain: vi.fn(), getAccess: vi.fn(), syncWorkouts: vi.fn(), openHealthSettings: vi.fn(), getRecoveryAccess: vi.fn(), syncRecovery: vi.fn(), requestHealthAccess: vi.fn(), canReadSteps: vi.fn(), syncSteps: vi.fn(), getMeasureAccess: vi.fn(), syncMeasures: vi.fn() }))
vi.mock('../garmin/sync', () => api)
vi.mock('../watch/watch', () => api)
vi.mock('../watch/access', () => api)
vi.mock('../watch/steps', () => api)
vi.mock('../body/health', () => ({ ...api, MEASURE_DATA: [], ONLY_HEALTH: [] }))
vi.mock('../recovery/sync', () => ({ ...api, NIGHT_DATA: [] }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))

/** The choice is read from what is saved when the app starts. */
async function open(isGarmin = true) {
  vi.resetModules()
  api.isConnected.mockResolvedValue(isGarmin)
  const { default: ConnectedApps } = await import('./ConnectedApps.vue')
  const wrapper = mount(ConnectedApps)
  await flushPromises()
  return wrapper
}
const saved = () => JSON.parse(localStorage.getItem('sources') ?? 'null')
const all = (source: string, steps = 'health') => ({ workouts: source, sleep: source, steps, body: source })

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  for (const mock of Object.values(api)) mock.mockReset().mockResolvedValue(undefined)
  api.syncBody.mockResolvedValue({ added: 0, problems: [] })
  api.getAccess.mockResolvedValue('full')
  api.getRecoveryAccess.mockResolvedValue([])
  api.canReadSteps.mockResolvedValue(false)
  api.getMeasureAccess.mockResolvedValue([])
})

it('asks which to use only with both connected, and reads Garmin again once it is chosen', async () => {
  expect((await open(false)).find('select').exists()).toBe(false)
  api.getAccess.mockResolvedValue('none')
  expect((await open()).find('select').exists()).toBe(false)
  api.getAccess.mockResolvedValue('full')
  const wrapper = await open()
  const box = wrapper.find('select')
  expect([wrapper.findAll('select').length, box.element.value]).toEqual([1, 'garmin'])
  await box.setValue('health')
  await flushPromises()
  expect([saved(), api.readAgain.mock.calls.length]).toEqual([all('health'), 0])
  await box.setValue('garmin')
  await flushPromises()
  expect([saved(), api.readAgain.mock.calls.length]).toEqual([all('garmin'), 1])
})

it('makes one choice of mixed ones from before, going by the one for workouts', async () => {
  localStorage.setItem('sources', JSON.stringify({ workouts: 'garmin', sleep: 'health', steps: 'health', body: 'garmin' }))
  expect((await open()).find('select').element.value).toBe('garmin')
  expect([saved(), api.readAgain.mock.calls.length]).toEqual([all('garmin'), 1])
  await open()
  expect(api.readAgain).toHaveBeenCalledOnce()
  localStorage.setItem('sources', JSON.stringify({ workouts: 'health', sleep: 'garmin' }))
  expect((await open()).find('select').element.value).toBe('health')
  expect([saved(), api.readAgain.mock.calls.length]).toEqual([all('health'), 1])
})

it('leaves steps as they were, and says when they come from Health Connect', async () => {
  const LINE = 'Steps still come from Health Connect'
  api.canReadSteps.mockResolvedValue(true)
  api.syncSteps.mockResolvedValue({ added: 0, found: 1 })
  const wrapper = await open()
  expect(wrapper.text()).toContain(LINE)
  expect(api.syncSteps).toHaveBeenCalledOnce()
  localStorage.setItem('sources', JSON.stringify(all('garmin', 'garmin')))
  const chosen = await open()
  expect(chosen.text()).not.toContain(LINE)
  await chosen.find('select').setValue('health')
  await flushPromises()
  expect(saved()).toEqual(all('health', 'garmin'))
})
