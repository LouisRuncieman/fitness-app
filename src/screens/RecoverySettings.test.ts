// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'

const { sync } = vi.hoisted(() => ({ sync: { getRecoveryAccess: vi.fn(), requestRecoveryAccess: vi.fn(), syncRecovery: vi.fn() } }))
vi.mock('../recovery/sync', () => sync)
vi.mock('../watch/watch', () => ({ openHealthSettings: vi.fn() }))
const { default: RecoverySettings } = await import('./RecoverySettings.vue')

const all = ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability']
const open = async () => {
  const wrapper = mount(RecoverySettings)
  await flushPromises()
  return wrapper
}
beforeEach(() => {
  sync.getRecoveryAccess.mockReset().mockResolvedValue(all)
  sync.requestRecoveryAccess.mockReset().mockResolvedValue(all)
  sync.syncRecovery.mockReset().mockResolvedValue({ added: 3, nights: 3, pulse: 1, resting: 0, hrv: 0 })
})

it('is not there without Health Connect', async () => {
  sync.getRecoveryAccess.mockResolvedValue('unsupported')
  expect((await open()).find('section').exists()).toBe(false)
})

it('asks first, and says what to do if Android does not', async () => {
  sync.getRecoveryAccess.mockResolvedValue([])
  sync.requestRecoveryAccess.mockResolvedValue([])
  const wrapper = await open()
  expect(sync.syncRecovery).not.toHaveBeenCalled()
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Open Health Connect')
})

it('shows what the watch really shares', async () => {
  const wrapper = await open()
  expect(wrapper.findAll('dd').map((item) => item.text())).toEqual(['3 days', '1 day', 'none', 'none'])
  expect(wrapper.emitted('logged')).toHaveLength(1)
})

it('says when nothing was shared, or reading failed', async () => {
  sync.syncRecovery.mockResolvedValue({ added: 0, nights: 0, pulse: 0, resting: 0, hrv: 0 })
  expect((await open()).text()).toContain('no sleep from')
  sync.syncRecovery.mockRejectedValue(new Error('busy'))
  expect((await open()).get('[role=alert]').text()).toContain('busy')
})

it('does not blame the watch for what is not allowed', async () => {
  sync.getRecoveryAccess.mockResolvedValue(['sleep'])
  const wrapper = await open()
  expect(wrapper.findAll('dd').map((item) => item.text())).toEqual(['3 days', 'not allowed', 'not allowed', 'not allowed'])
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(sync.syncRecovery).toHaveBeenLastCalledWith(all)
  expect(wrapper.find('button').exists()).toBe(false)
})
