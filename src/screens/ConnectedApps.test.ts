// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ connect: vi.fn(), disconnect: vi.fn(), isConnected: vi.fn(), syncBody: vi.fn(), readAgain: vi.fn(), olderYears: vi.fn(), readOlder: vi.fn(), askSoon: vi.fn(), getAccess: vi.fn(), syncWorkouts: vi.fn(), openHealthSettings: vi.fn(), getRecoveryAccess: vi.fn(), syncRecovery: vi.fn(), requestHealthAccess: vi.fn(), canReadSteps: vi.fn(), syncSteps: vi.fn(), getMeasureAccess: vi.fn(), syncMeasures: vi.fn() }))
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

const boxes = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.findAll('select').map((box) => (box.element as HTMLSelectElement).value)

it('offers a choice only with both connected, one for each kind', async () => {
  expect((await open(false)).find('select').exists()).toBe(false)
  api.getAccess.mockResolvedValue('none')
  expect((await open()).find('select').exists()).toBe(false)
  api.getAccess.mockResolvedValue('full')
  const wrapper = await open()
  expect(boxes(wrapper)).toEqual(['garmin', 'garmin', 'garmin', 'health'])
  await wrapper.find('select[aria-label^="Sleep"]').setValue('health')
  await flushPromises()
  expect([saved(), api.readAgain.mock.calls.length]).toEqual([{ workouts: 'garmin', sleep: 'health', body: 'garmin', steps: 'health' }, 0])
  await wrapper.find('select[aria-label="Steps"]').setValue('garmin')
  await flushPromises()
  expect([saved().steps, api.readAgain.mock.calls.length]).toEqual(['garmin', 1])
})

it('keeps the choices that were made before', async () => {
  localStorage.setItem('sources', JSON.stringify({ workouts: 'health', sleep: 'garmin' }))
  expect(boxes(await open())).toEqual(['health', 'garmin', 'garmin', 'health'])
  expect(api.readAgain).not.toHaveBeenCalled()
})

it('lets a second app take over everything it has', async () => {
  localStorage.setItem('sources', JSON.stringify({ workouts: 'health', sleep: 'health', body: 'health' }))
  const wrapper = await open(false)
  api.connect.mockResolvedValue(undefined)
  await wrapper.find('input[type=password]').setValue('key')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(boxes(wrapper)).toEqual(['garmin', 'garmin', 'garmin', 'garmin'])
  expect(wrapper.text()).toContain('Garmin has taken over')
})

it('asks Garmin at once when Health Connect brings a new workout', async () => {
  api.syncWorkouts.mockResolvedValue({ added: 1, found: 1, otherApps: [] })
  await open()
  expect(api.askSoon).toHaveBeenCalled()
})
