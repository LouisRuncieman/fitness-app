// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ getAccess: vi.fn(), syncWorkouts: vi.fn(), openHealthSettings: vi.fn(), getRecoveryAccess: vi.fn(), syncRecovery: vi.fn(), requestHealthAccess: vi.fn(), canReadSteps: vi.fn(), syncSteps: vi.fn(), isConnected: vi.fn(), getMeasureAccess: vi.fn(), syncMeasures: vi.fn() }))
const all = vi.hoisted(() => ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability'])
vi.mock('../watch/watch', () => api)
vi.mock('../watch/access', () => api)
vi.mock('../watch/steps', () => api)
vi.mock('../body/health', () => ({ ...api, MEASURE_DATA: ['weight', 'bloodPressure'], ONLY_HEALTH: ['bloodPressure'] }))
vi.mock('../garmin/sync', () => api)
vi.mock('../recovery/sync', () => ({ ...api, NIGHT_DATA: all }))
const { default: HealthSettings } = await import('./HealthSettings.vue')

const open = async () => {
  const wrapper = mount(HealthSettings)
  await flushPromises()
  const press = async (label: string) => {
    await wrapper.findAll('button').find((button) => button.text() === label)!.trigger('click')
    await flushPromises()
  }
  return { wrapper, press, rows: () => wrapper.findAll('dd').map((item) => item.text()), errors: () => wrapper.findAll('[role=alert]').map((item) => item.text()) }
}
enableAutoUnmount(afterEach)
beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getAccess.mockResolvedValue('full')
  api.isConnected.mockResolvedValue(false)
  api.canReadSteps.mockResolvedValue(true)
  api.syncSteps.mockResolvedValue({ added: 0, found: 14 })
  api.syncWorkouts.mockResolvedValue({ added: 0, found: 2, otherApps: [] })
  api.getMeasureAccess.mockResolvedValue(['weight', 'bloodPressure'])
  api.syncMeasures.mockResolvedValue({ added: 0, found: {} })
  api.getRecoveryAccess.mockResolvedValue(all)
  api.syncRecovery.mockResolvedValue({ added: 0, nights: 3, pulse: 1, resting: 0, hrv: 0 })
})

it('says when Health Connect is not there', async () => {
  api.getAccess.mockResolvedValue('unsupported')
  api.getRecoveryAccess.mockResolvedValue('unsupported')
  const { wrapper } = await open()
  expect(wrapper.text()).toContain('not available')
  expect(wrapper.find('button').exists()).toBe(false)
})

it('asks for everything at once, and says what to do if Android does not ask', async () => {
  api.getAccess.mockResolvedValue('none')
  api.getRecoveryAccess.mockResolvedValue([])
  const { wrapper, press } = await open()
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Connect'])
  await press('Connect')
  expect(api.requestHealthAccess).toHaveBeenCalledOnce()
  expect([api.syncWorkouts, api.syncRecovery].map((sync) => sync.mock.calls.length)).toEqual([0, 0])
  await press('Open Health Connect')
  expect(api.openHealthSettings).toHaveBeenCalledOnce()
})

it('shows what was found, and what is not allowed', async () => {
  expect((await open()).rows()).toEqual(['2 workouts', '14 days', '3 nights', '1 night', 'none', 'none'])
  api.getRecoveryAccess.mockResolvedValue(['sleep'])
  api.canReadSteps.mockResolvedValue(false)
  const { rows, press, wrapper } = await open()
  expect(rows()).toEqual(['2 workouts', 'not allowed', '3 nights', 'not allowed', 'not allowed', 'not allowed'])
  api.getRecoveryAccess.mockResolvedValue(all)
  api.canReadSteps.mockResolvedValue(true)
  await press('Allow the rest')
  expect(wrapper.text()).not.toContain('not allowed')
})

it('says what a refresh found, only when asked', async () => {
  const { wrapper, press } = await open()
  const status = () => wrapper.find('[role=status]')
  expect(status().exists()).toBe(false)
  await press('Refresh')
  expect(status().text()).toContain('nothing new')
  api.syncWorkouts.mockResolvedValue({ added: 1, found: 3, otherApps: [] })
  await press('Refresh')
  expect(status().text()).toContain('1 added')
  expect(wrapper.emitted('logged')).toHaveLength(1)
})

it('still reads sleep when the workouts fail, and the other way round', async () => {
  api.syncWorkouts.mockRejectedValue(new Error('busy'))
  api.syncRecovery.mockResolvedValue({ added: 1, nights: 1, pulse: 0, resting: 0, hrv: 0 })
  const first = await open()
  expect([first.errors(), first.rows()[2]]).toEqual([['Workouts could not be read. busy'], '1 night'])
  expect(first.wrapper.emitted('logged')).toHaveLength(1)
  api.syncWorkouts.mockResolvedValue({ added: 1, found: 1, otherApps: [] })
  api.syncRecovery.mockRejectedValue(new Error('no'))
  const second = await open()
  expect([second.errors(), second.rows()[0]]).toEqual([['Sleep could not be read. no'], '1 workout'])
})

it('hands over a new workout while the nights are still being read, and again the next time', async () => {
  api.syncRecovery.mockReturnValue(new Promise(() => {}))
  api.syncWorkouts.mockResolvedValue({ added: 1, found: 1, otherApps: [] })
  const { wrapper } = await open()
  expect(wrapper.emitted('logged')).toHaveLength(1)
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(wrapper.emitted('logged')).toHaveLength(2)
  expect(api.syncRecovery).toHaveBeenCalledOnce()
})

it('reads weight from Health Connect, but only blood pressure once Garmin has the rest', async () => {
  api.syncMeasures.mockResolvedValue({ added: 1, found: { weight: 1, systolic: 2, diastolic: 2 } })
  expect((await open()).rows().slice(-2)).toEqual(['1 day', '2 days'])
  expect(api.syncMeasures).toHaveBeenLastCalledWith(['weight', 'bloodPressure'])
  api.isConnected.mockResolvedValue(true)
  await open()
  expect(api.syncMeasures).toHaveBeenLastCalledWith(['bloodPressure'])
})
